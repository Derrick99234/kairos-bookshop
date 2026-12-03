import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { ok, err } from "@/lib/utils";

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) return err("Unauthorized", 401);

  const { id } = await params;
  const { status } = await req.json();

  const VALID_STATUSES = ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"];
  if (!VALID_STATUSES.includes(status)) return err("Invalid status");

  const order = await prisma.order.findUnique({ where: { id } });
  if (!order) return err("Order not found", 404);

  const isAdmin = (session.user as { role?: string }).role === "ADMIN";
  const isOwner = order.userId === session.user.id;

  if (!isAdmin && !isOwner) return err("Forbidden", 403);

  if (!isAdmin && status !== "CANCELLED") return err("You can only cancel orders");
  if (!isAdmin && order.status !== "PENDING") return err("Only pending orders can be cancelled");

  await prisma.order.update({ where: { id }, data: { status } });

  // Stock is only taken when an order is paid, so only paid orders give it back.
  if (status === "CANCELLED" && order.status !== "CANCELLED" && order.paymentStatus === "PAID") {
    const items = await prisma.orderItem.findMany({
      where: { orderId: order.id },
      select: { variantId: true, quantity: true, format: true },
    });
    for (const item of items) {
      if (item.format === "HARDCOPY" && item.variantId) {
        await prisma.bookVariant.update({
          where: { id: item.variantId },
          data: { stock: { increment: item.quantity } },
        });
      }
    }
  }

  return ok({ updated: true });
}
