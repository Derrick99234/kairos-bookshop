import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin-auth";
import { SALE_WHERE } from "@/lib/admin-orders";
import { ok, err } from "@/lib/utils";

/** One customer's profile: contact details, paid orders, spend, recent orders and softcopies owned. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await requireAdmin())) return err("Forbidden", 403);
  const { id } = await params;
  const user = await prisma.user.findUnique({ where: { id }, select: { id: true, name: true, email: true, phone: true, createdAt: true } });
  if (!user) return err("Customer not found", 404);

  const [paid, recent, library] = await Promise.all([
    prisma.order.aggregate({ where: { userId: id, ...SALE_WHERE }, _count: { _all: true }, _sum: { total: true } }),
    prisma.order.findMany({ where: { userId: id }, orderBy: { createdAt: "desc" }, take: 5, select: { id: true, orderNumber: true, total: true, createdAt: true, status: true, paymentStatus: true } }),
    prisma.orderItem.count({ where: { format: { not: "HARDCOPY" }, fulfillmentStatus: "DOWNLOADABLE", order: { userId: id, ...SALE_WHERE } } }),
  ]);
  return ok({ customer: user, orders: paid._count._all, spent: paid._sum.total ?? 0, recent, library });
}
