import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin-auth";
import { MAX_FEATURED } from "@/lib/admin-books";
import { ok, err } from "@/lib/utils";

const select = {
  id: true, title: true, slug: true, imageUrl: true, published: true,
  category: { select: { name: true } },
  variants: { select: { format: true, price: true, downloadUrl: true } },
} as const;

/** The homepage picks ("Start with these"), in the order the homepage shows them. */
export async function GET() {
  if (!(await requireAdmin())) return err("Forbidden", 403);
  const books = await prisma.book.findMany({ where: { featured: true }, orderBy: { featuredAt: "desc" }, select });
  return ok({ books: books.map(({ variants, ...b }) => ({ ...b, ready: !variants.some((v) => v.format === "SOFTCOPY" && !v.downloadUrl), price: Math.min(...variants.map((v) => v.price)) })), max: MAX_FEATURED });
}

/**
 * Replaces the homepage picks. Body: { bookIds: string[] } in display order (first = shown first).
 * The homepage sorts by featuredAt (newest first), so each pick gets a timestamp one second apart.
 */
export async function PUT(req: Request) {
  if (!(await requireAdmin())) return err("Forbidden", 403);
  const { bookIds } = await req.json().catch(() => ({}));
  if (!Array.isArray(bookIds) || bookIds.some((id) => typeof id !== "string")) return err("Send a list of book ids");
  const ids = [...new Set(bookIds as string[])];
  if (ids.length > MAX_FEATURED) return err(`The homepage shows up to ${MAX_FEATURED} books.`);

  const found = await prisma.book.findMany({ where: { id: { in: ids } }, select: { id: true, published: true, title: true } });
  if (found.length !== ids.length) return err("One of those books no longer exists.");
  const hidden = found.find((b) => !b.published);
  if (hidden) return err(`"${hidden.title}" is hidden, so it can't be shown on the homepage. Put it on the store first.`);

  const now = Date.now();
  await prisma.$transaction([
    prisma.book.updateMany({ where: { featured: true, id: { notIn: ids } }, data: { featured: false, featuredAt: null } }),
    ...ids.map((id, i) => prisma.book.update({ where: { id }, data: { featured: true, featuredAt: new Date(now - i * 1000) } })),
  ]);
  return GET();
}
