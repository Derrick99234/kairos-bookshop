import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin-auth";
import { categorySchema } from "@/lib/validations";
import { ok, err, slugify } from "@/lib/utils";

/** Categories in shop order, with how many books each has. */
export async function GET() {
  if (!(await requireAdmin())) return err("Forbidden", 403);
  const categories = await prisma.category.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { books: true } } },
  });
  return ok(categories);
}

export async function POST(req: Request) {
  if (!(await requireAdmin())) return err("Forbidden", 403);
  try {
    const body = await req.json();
    const parsed = categorySchema.safeParse({ ...body, slug: body.slug || slugify(body.name || "") });
    if (!parsed.success) return err(parsed.error.issues[0].message);
    const clash = await prisma.category.findFirst({ where: { OR: [{ name: parsed.data.name }, { slug: parsed.data.slug }] } });
    if (clash) return err("A category with that name or web address already exists.");
    const last = await prisma.category.aggregate({ _max: { sortOrder: true } });
    const category = await prisma.category.create({ data: { ...parsed.data, sortOrder: (last._max.sortOrder ?? 0) + 1 } });
    return ok(category, 201);
  } catch {
    return err("Something went wrong", 500);
  }
}
