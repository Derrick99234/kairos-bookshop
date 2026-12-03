import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin-auth";
import { ok, err } from "@/lib/utils";

/** Subscribe or unsubscribe one address. Body: { subscribed: boolean } */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await requireAdmin())) return err("Forbidden", 403);
  const { id } = await params;
  const { subscribed } = await req.json().catch(() => ({}));
  if (typeof subscribed !== "boolean") return err("Send subscribed: true or false");
  const row = await prisma.newsletterSubscriber.update({ where: { id }, data: { subscribed } }).catch(() => null);
  if (!row) return err("Subscriber not found", 404);
  return ok(row);
}
