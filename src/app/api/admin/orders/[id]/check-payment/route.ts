import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin-auth";
import { findPaymentForOrder } from "@/lib/paystack";
import { fulfilPaidOrder } from "@/lib/fulfil";
import { ok, err } from "@/lib/utils";

/**
 * Asks Paystack whether an unpaid order was actually paid. If a successful payment for the full
 * amount is found, the order is marked paid and the books are released, as at checkout.
 */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await requireAdmin())) return err("Forbidden", 403);
  const { id } = await params;
  const order = await prisma.order.findUnique({ where: { id }, select: { id: true, total: true, createdAt: true, paymentStatus: true } });
  if (!order) return err("Order not found", 404);
  if (order.paymentStatus === "PAID") return ok({ found: true, alreadyPaid: true });

  try {
    const payment = await findPaymentForOrder(order.id, order.createdAt);
    if (!payment) return ok({ found: false });
    if (payment.amount < Math.round(order.total * 100)) {
      return ok({ found: true, paid: false, message: `Paystack received ₦${(payment.amount / 100).toLocaleString()}, less than the order total. Contact the customer before releasing the books.` });
    }
    await fulfilPaidOrder(order.id, payment.reference);
    return ok({ found: true, paid: true, reference: payment.reference });
  } catch (e) {
    return err(e instanceof Error ? e.message : "Couldn't reach Paystack. Try again in a minute.", 502);
  }
}
