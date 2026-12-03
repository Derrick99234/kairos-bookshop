import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin-auth";
import { ok, err } from "@/lib/utils";

/** Saves the shop order of categories. Body: { ids: string[] } first to last. */
export async function POST(req: Request) {
  if (!(await requireAdmin())) return err("Forbidden", 403);
  const { ids } = await req.json().catch(() => ({}));
  if (!Array.isArray(ids) || ids.some((i) => typeof i !== "string")) return err("Send a list of category ids");
  await prisma.$transaction(ids.map((id: string, i: number) => prisma.category.update({ where: { id }, data: { sortOrder: i + 1 } })));
  return ok({ saved: true });
}
