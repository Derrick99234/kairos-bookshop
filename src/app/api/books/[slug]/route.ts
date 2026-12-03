import { prisma } from "@/lib/prisma";
import { ok, err } from "@/lib/utils";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const book = await prisma.book.findUnique({
    where: { slug },
    include: {
      category: true,
      // Never expose softcopy download links or reviewer account details publicly.
      variants: { omit: { downloadUrl: true } },
      audioLinks: { orderBy: { sortOrder: "asc" }, select: { id: true, platform: true, label: true, url: true } },
      reviews: { include: { user: { select: { name: true } } }, orderBy: { createdAt: "desc" } },
    },
  });

  if (!book) return err("Book not found", 404);
  return ok(book);
}
