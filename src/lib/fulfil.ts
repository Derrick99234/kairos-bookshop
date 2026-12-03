import { prisma } from "./prisma";
import { sendOrderConfirmation } from "./email";

/**
 * Marks an order paid and releases its books, exactly once:
 * printed copies take stock and wait to be shipped, softcopies become downloadable,
 * the customer's cart is emptied and the confirmation email is sent.
 * Returns true if this call did the work, false if the order was already paid.
 */
export async function fulfilPaidOrder(orderId: string, reference: string): Promise<boolean> {
  // Claim the order atomically so repeat calls (refreshes, retries) don't double-decrement stock or re-send emails.
  const claimed = await prisma.order.updateMany({
    where: { id: orderId, paymentStatus: { not: "PAID" } },
    data: { paymentStatus: "PAID", status: "CONFIRMED", paymentReference: reference },
  });
  if (claimed.count !== 1) return false;

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { userId: true, email: true, orderNumber: true, items: { select: { id: true, variantId: true, quantity: true, format: true } } },
  });
  if (!order) return false;

  for (const item of order.items) {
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
  return true;
}
