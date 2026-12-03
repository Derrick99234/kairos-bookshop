import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin-auth";
import { SALE_WHERE } from "@/lib/admin-orders";
import { sendDownloadLinks } from "@/lib/email";
import { ok, err } from "@/lib/utils";

/** Emails the customer a download link for every softcopy they own (one per book). */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await requireAdmin())) return err("Forbidden", 403);
  const { id } = await params;
  const user = await prisma.user.findUnique({ where: { id }, select: { name: true, email: true } });
  if (!user) return err("Customer not found", 404);

  const items = await prisma.orderItem.findMany({
    where: { format: { not: "HARDCOPY" }, fulfillmentStatus: "DOWNLOADABLE", order: { userId: id, ...SALE_WHERE } },
    orderBy: { order: { createdAt: "desc" } },
    select: { id: true, title: true, bookId: true },
  });
  const perBook = [...new Map(items.map((i) => [i.bookId, i])).values()];
  if (!perBook.length) return err("This customer doesn't own any softcopies yet.");

  const sent = await sendDownloadLinks(user.email, user.name, perBook).catch(() => false);
  if (!sent) return err("Email isn't set up yet. Add your mail server in Settings → Emails to customers.", 503);
  return ok({ sent: perBook.length, email: user.email });
}
