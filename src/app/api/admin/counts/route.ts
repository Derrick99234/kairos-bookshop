import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin-auth";
import { orderGroupWhere } from "@/lib/admin-orders";
import { ok, err } from "@/lib/utils";

/** Small counts for the admin sidebar: orders to ship, books, books missing a PDF, unanswered messages. */
export async function GET() {
  if (!(await requireAdmin())) return err("Forbidden", 403);
  const [toShip, books, missingPdf, unanswered] = await Promise.all([
    prisma.order.count({ where: orderGroupWhere("ship") }),
    prisma.book.count(),
    prisma.book.count({ where: { published: true, variants: { some: { format: "SOFTCOPY", downloadUrl: "" } } } }),
    prisma.contactInquiry.count({ where: { replied: false } }),
  ]);
  return ok({ toShip, books, missingPdf, unanswered });
}
