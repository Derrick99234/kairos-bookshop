import { prisma } from "@/lib/prisma";
import { verifyPayment } from "@/lib/paystack";
import { ok, err } from "@/lib/utils";
import { fulfilPaidOrder } from "@/lib/fulfil";

/**
 * Confirms a Paystack payment and fulfils the order exactly once.
 * Returns { verified, status, orderId?, orderNumber? } — `verified` is only true for a successful,
 * fully-paid transaction, so the callback page can show the right result.
 */
export async function POST(req: Request) {
  try {
    const { reference } = await req.json();
    if (!reference || typeof reference !== "string") return err("Reference is required");

    const payment = await verifyPayment(reference);
    const payStatus = payment?.data?.status;
    if (!payment?.status || payStatus !== "success") {
      return ok({ verified: false, status: payStatus || "failed" });
    }

    const orderId = payment.data.metadata?.orderId as string | undefined;
    const order = orderId
      ? await prisma.order.findUnique({ where: { id: orderId } })
      : await prisma.order.findFirst({ where: { orderNumber: { contains: reference.split("-")[1] } } });
    if (!order) return ok({ verified: false, status: "order_not_found" });

    // Paystack amounts are in kobo. Never fulfil an order for less than it costs.
    if (payment.data.amount < Math.round(order.total * 100)) {
      console.error(`Payment amount mismatch for order ${order.orderNumber}: paid ${payment.data.amount}, expected ${Math.round(order.total * 100)}`);
      return ok({ verified: false, status: "amount_mismatch", orderNumber: order.orderNumber });
    }

    await fulfilPaidOrder(order.id, reference);

    return ok({ verified: true, status: "success", orderId: order.id, orderNumber: order.orderNumber });
  } catch (e) {
    console.error(e);
    return err("Something went wrong", 500);
  }
}
