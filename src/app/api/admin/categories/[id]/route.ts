import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin-auth";
import { ok, err, slugify } from "@/lib/utils";

type Params = { params: Promise<{ id: string }> };

export async function PUT(req: Request, { params }: Params) {
  if (!(await requireAdmin())) return err("Forbidden", 403);
  try {
    const { id } = await params;
    const { name, slug, description, imageUrl, icon } = await req.json();
    if (name !== undefined && !String(name).trim()) return err("Give the category a name.");
    const data = {
      ...(name !== undefined && { name: String(name).trim() }),
      ...(slug !== undefined && { slug: slugify(String(slug)) || slugify(String(name ?? "")) }),
      ...(description !== undefined && { description: String(description) }),
      ...(imageUrl !== undefined && { imageUrl: String(imageUrl) }),
      ...(icon !== undefined && { icon: String(icon).slice(0, 60) }),
    };
    const clash = await prisma.category.findFirst({
      where: { id: { not: id }, OR: [...(data.name ? [{ name: data.name }] : []), ...(data.slug ? [{ slug: data.slug }] : [])] },
    });
    if (clash) return err("Another category already uses that name or web address.");
    const category = await prisma.category.update({ where: { id }, data, include: { _count: { select: { books: true } } } });
    return ok(category);
  } catch {
    return err("Something went wrong", 500);
  }
}

export async function DELETE(_req: Request, { params }: Params) {
  if (!(await requireAdmin())) return err("Forbidden", 403);
  const { id } = await params;
  const count = await prisma.book.count({ where: { categoryId: id } });
  if (count > 0) return err(`Move this category's ${count} book${count === 1 ? "" : "s"} to another category first.`, 409);
  await prisma.category.delete({ where: { id } });
  return ok({ message: "Category deleted" });
}
