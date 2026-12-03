import { prisma } from "@/lib/prisma";
import { verifyPayment } from "@/lib/paystack";
import { ok, err } from "@/lib/utils";
import { sendOrderConfirmation } from "@/lib/email";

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

    // Claim the order atomically so repeat calls (refreshes, retries) don't double-decrement stock or re-send emails.
    const claimed = await prisma.order.updateMany({
      where: { id: order.id, paymentStatus: { not: "PAID" } },
      data: { paymentStatus: "PAID", status: "CONFIRMED", paymentReference: reference },
    });

    if (claimed.count === 1) {
      const items = await prisma.orderItem.findMany({
        where: { orderId: order.id },
        select: { id: true, variantId: true, quantity: true, format: true },
      });

      for (const item of items) {
        if (item.format === "HARDCOPY") {
          if (item.variantId) {
            await prisma.bookVariant.update({ where: { id: item.variantId }, data: { stock: { decrement: item.quantity } } });
          }
          await prisma.orderItem.update({ where: { id: item.id }, data: { fulfillmentStatus: "SHIPPING" } });
        } else {
          await prisma.orderItem.update({ where: { id: item.id }, data: { fulfillmentStatus: "DOWNLOADABLE" } });
        }
      }

      const cart = await prisma.cart.findUnique({ where: { userId: order.userId } });
      if (cart) await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });

      await sendOrderConfirmation(order.email, order.orderNumber);
    }

    return ok({ verified: true, status: "success", orderId: order.id, orderNumber: order.orderNumber });
  } catch (e) {
    console.error(e);
    return err("Something went wrong", 500);
  }
}
