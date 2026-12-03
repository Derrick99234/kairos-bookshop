import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin-auth";
import { bookSchema } from "@/lib/validations";
import { parseAudioLinks } from "@/lib/audiobook";
import { enforceMaxFeatured, parseVariants, publishProblem, saveVariants, uniqueBookSlug } from "@/lib/admin-books";
import { ok, err } from "@/lib/utils";

type Params = { params: Promise<{ slug: string }> };

const fullBook = (slug: string) =>
  prisma.book.findUnique({
    where: { slug },
    include: {
      category: { select: { id: true, name: true } },
      variants: true,
      audioLinks: { orderBy: { sortOrder: "asc" } },
      _count: { select: { orderItems: true } },
    },
  });

export async function GET(_req: Request, { params }: Params) {
  if (!(await requireAdmin())) return err("Forbidden", 403);
  const book = await fullBook((await params).slug);
  if (!book) return err("Book not found", 404);
  const featuredCount = await prisma.book.count({ where: { featured: true } });
  return ok({ book, featuredCount });
}

export async function PUT(req: Request, { params }: Params) {
  if (!(await requireAdmin())) return err("Forbidden", 403);

  try {
    const { slug } = await params;
    const book = await prisma.book.findUnique({ where: { slug }, include: { variants: true } });
    if (!book) return err("Book not found", 404);

    const { variants: rawVariants, audioLinks, ...bookData } = await req.json();
    const parsed = bookSchema.partial().safeParse(bookData);
    if (!parsed.success) return err(parsed.error.issues[0].message);

    // undefined = leave formats / audio links as they are.
    const v = rawVariants === undefined ? null : parseVariants(rawVariants);
    if (v && "error" in v) return err(v.error);
    const audio = audioLinks === undefined ? null : parseAudioLinks(audioLinks);
    if (audio && "error" in audio) return err(audio.error);

    const willPublish = parsed.data.published ?? book.published;
    const problem = publishProblem(v ? v.variants : book.variants);
    if (willPublish && problem) return err(problem);

    const { featured, slug: newSlug, ...rest } = parsed.data;
    const data: Record<string, unknown> = { ...rest };
    if (featured !== undefined && featured !== book.featured) {
      data.featured = featured;
      data.featuredAt = featured ? new Date() : null;
    }
    if (newSlug && newSlug !== slug) data.slug = await uniqueBookSlug(newSlug, book.id);

    if (v) {
      const variantError = await saveVariants(book.id, v.variants);
      if (variantError) return err(variantError);
    }
    const updated = await prisma.book.update({
      where: { id: book.id },
      data: { ...data, audioLinks: audio ? { deleteMany: {}, create: audio.links } : undefined },
    });
    if (data.featured === true) await enforceMaxFeatured();

    return ok(await fullBook(updated.slug));
  } catch (e) {
    console.error(e);
    return err("Something went wrong", 500);
  }
}

export async function DELETE(_req: Request, { params }: Params) {
  if (!(await requireAdmin())) return err("Forbidden", 403);
  const { slug } = await params;
  const book = await prisma.book.findUnique({ where: { slug }, select: { id: true, _count: { select: { orderItems: true } } } });
  if (!book) return err("Book not found", 404);
  if (book._count.orderItems > 0) {
    return err("This book has been ordered, so deleting it would break customers' orders and downloads. Hide it instead.", 409);
  }
  await prisma.cartItem.deleteMany({ where: { variant: { bookId: book.id } } });
  await prisma.wishlistItem.deleteMany({ where: { bookId: book.id } });
  await prisma.review.deleteMany({ where: { bookId: book.id } });
  await prisma.book.delete({ where: { id: book.id } });
  return ok({ message: "Book deleted" });
}
