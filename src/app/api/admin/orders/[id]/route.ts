import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin-auth";
import { groupOf, SALE_WHERE } from "@/lib/admin-orders";
import { sendShippingUpdate } from "@/lib/email";
import { ok, err } from "@/lib/utils";

type Params = { params: Promise<{ id: string }> };

async function load(id: string) {
  return prisma.order.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, name: true, email: true, phone: true } },
      shippingAddress: true,
      items: { select: { id: true, title: true, quantity: true, price: true, format: true, fulfillmentStatus: true, book: { select: { imageUrl: true, slug: true } } } },
    },
  });
}

export async function GET(_req: Request, { params }: Params) {
  if (!(await requireAdmin())) return err("Forbidden", 403);
  const { id } = await params;
  const order = await load(id);
  if (!order) return err("Order not found", 404);

  const [orderCount, spent] = await Promise.all([
    prisma.order.count({ where: { userId: order.userId } }),
    prisma.order.aggregate({ where: { userId: order.userId, ...SALE_WHERE }, _sum: { total: true } }),
  ]);
  return ok({ order, group: groupOf(order), customer: { orderCount, spent: spent._sum.total ?? 0 } });
}

/**
 * Body: { action: "ship", trackingNumber? } | { action: "unship" } | { action: "deliver" } | { action: "cancel" }
 *     | { adminNote } | { trackingNumber }
 */
export async function PATCH(req: Request, { params }: Params) {
  if (!(await requireAdmin())) return err("Forbidden", 403);
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const order = await load(id);
  if (!order) return err("Order not found", 404);

  const printed = order.items.filter((i) => i.format === "HARDCOPY");
  let emailSent: boolean | undefined;

  switch (body.action) {
    case "ship": {
      if (order.paymentStatus !== "PAID") return err("This order isn't paid yet, so it can't be shipped.");
      if (!printed.length) return err("This order has no printed copies to ship.");
      if (order.status === "CANCELLED") return err("This order was cancelled.");
      const trackingNumber = typeof body.trackingNumber === "string" ? body.trackingNumber.trim().slice(0, 100) : order.trackingNumber;
      await prisma.order.update({ where: { id }, data: { status: "SHIPPED", shippedAt: new Date(), trackingNumber } });
      await prisma.orderItem.updateMany({ where: { orderId: id, format: "HARDCOPY" }, data: { fulfillmentStatus: "SHIPPED" } });
      emailSent = await sendShippingUpdate(order.email, order.user?.name ?? "", order.orderNumber, printed.map((i) => i.title), trackingNumber).catch(() => false);
      break;
    }
    case "unship":
      if (order.status !== "SHIPPED") return err("Only a shipped order can be moved back.");
      await prisma.order.update({ where: { id }, data: { status: "CONFIRMED", shippedAt: null } });
      await prisma.orderItem.updateMany({ where: { orderId: id, format: "HARDCOPY" }, data: { fulfillmentStatus: "SHIPPING" } });
      break;
    case "deliver":
      if (order.status !== "SHIPPED") return err("Mark the order as shipped first.");
      await prisma.order.update({ where: { id }, data: { status: "DELIVERED" } });
      await prisma.orderItem.updateMany({ where: { orderId: id, format: "HARDCOPY" }, data: { fulfillmentStatus: "DELIVERED" } });
      break;
    case "cancel": {
      if (order.status === "CANCELLED") return err("This order is already cancelled.");
      await prisma.order.update({ where: { id }, data: { status: "CANCELLED" } });
      // Stock is only taken when an order is paid, so only paid, unshipped orders give it back.
      if (order.paymentStatus === "PAID" && !["SHIPPED", "DELIVERED"].includes(order.status)) {
        const items = await prisma.orderItem.findMany({ where: { orderId: id, format: "HARDCOPY" }, select: { variantId: true, quantity: true } });
        for (const item of items) {
          if (item.variantId) await prisma.bookVariant.update({ where: { id: item.variantId }, data: { stock: { increment: item.quantity } } });
        }
      }
      break;
    }
    default: {
      const data: { adminNote?: string; trackingNumber?: string } = {};
      if (typeof body.adminNote === "string") data.adminNote = body.adminNote.slice(0, 2000);
      if (typeof body.trackingNumber === "string") data.trackingNumber = body.trackingNumber.trim().slice(0, 100);
      if (!Object.keys(data).length) return err("Nothing to update");
      await prisma.order.update({ where: { id }, data });
    }
  }

  const updated = await load(id);
  return ok({ order: updated, group: updated ? groupOf(updated) : null, emailSent });
}
