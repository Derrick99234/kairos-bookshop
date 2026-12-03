import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { bookSchema } from "@/lib/validations";
import { ok, err } from "@/lib/utils";
import { parseAudioLinks } from "@/lib/audiobook";

async function checkAdmin() {
  const session = await auth();
  if (!session?.user?.id || (session.user as { role: string }).role !== "ADMIN") {
    return false;
  }
  return true;
}

const MAX_FEATURED = 4;

async function enforceMaxFeatured(excludeBookId?: string) {
  const featured = await prisma.book.findMany({
    where: {
      featured: true,
      ...(excludeBookId ? { id: { not: excludeBookId } } : {}),
    },
    orderBy: { featuredAt: "asc" },
    select: { id: true, featuredAt: true },
  });

  if (featured.length > MAX_FEATURED) {
    const toRemove = featured.slice(0, featured.length - MAX_FEATURED);
    await prisma.book.updateMany({
      where: { id: { in: toRemove.map((b) => b.id) } },
      data: { featured: false, featuredAt: null },
    });
  }
}

export async function PUT(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  if (!(await checkAdmin())) return err("Forbidden", 403);

  try {
    const { slug } = await params;
    const body = await req.json();
    const { variants, audioLinks, ...bookData } = body;
    // undefined = leave links untouched; an array (even empty) replaces them.
    const audio = audioLinks === undefined ? null : parseAudioLinks(audioLinks);
    if (audio && "error" in audio) return err(audio.error);

    const parsed = bookSchema.partial().safeParse(bookData);
    if (!parsed.success) return err(parsed.error.issues[0].message);

    const book = await prisma.book.findUnique({ where: { slug } });
    if (!book) return err("Book not found", 404);

    const { featured, ...rest } = parsed.data;

    const data: Record<string, unknown> = { ...rest };
    if (featured !== undefined && featured !== book.featured) {
      data.featured = featured;
      data.featuredAt = featured ? new Date() : null;
    }

    const updatedBook = await prisma.book.update({
      where: { slug },
      data: {
        ...data,
        variants: variants
          ? {
              deleteMany: {},
              create: variants.map((v: { format: string; price: number; comparePrice?: number; priceUsd?: number; comparePriceUsd?: number; stock?: number; sku?: string; downloadUrl?: string }) => ({
                format: v.format,
                price: v.price,
                comparePrice: v.comparePrice || 0,
                priceUsd: v.priceUsd || 0,
                comparePriceUsd: v.comparePriceUsd || 0,
                stock: v.stock || 0,
                sku: v.sku || "",
                downloadUrl: v.downloadUrl || "",
              })),
            }
          : undefined,
        audioLinks: audio ? { deleteMany: {}, create: audio.links } : undefined,
      },
      include: { variants: true, audioLinks: { orderBy: { sortOrder: "asc" } } },
    });

    if (data.featured === true) await enforceMaxFeatured(updatedBook.id);

    return ok(updatedBook);
  } catch {
    return err("Something went wrong", 500);
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  if (!(await checkAdmin())) return err("Forbidden", 403);

  try {
    const { slug } = await params;
    await prisma.book.delete({ where: { slug } });
    return ok({ message: "Book deleted" });
  } catch {
    return err("Something went wrong", 500);
  }
}
