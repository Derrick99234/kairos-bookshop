import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { initializePayment } from "@/lib/paystack";
import { generateOrderNumber, ok, err } from "@/lib/utils";
import crypto from "crypto";
import { deliveryFee } from "@/lib/delivery";
import { getPublicStoreSettings } from "@/lib/settings";

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) return err("Unauthorized", 401);

  try {
    const body = await req.json();
    const { shippingAddressId, street, city, state, phone } = body;

    const cart = await prisma.cart.findUnique({
      where: { userId: session.user.id },
      include: {
        items: {
          include: {
            variant: { include: { book: true } },
          },
        },
      },
    });

    if (!cart || cart.items.length === 0) return err("Cart is empty");

    const hasPrinted = cart.items.some((item) => item.variant.format === "HARDCOPY");
    let shippingId: string | null = null;

    // A saved address must belong to the signed-in customer.
    if (shippingAddressId) {
      const owned = await prisma.address.findFirst({ where: { id: shippingAddressId, userId: session.user.id }, select: { id: true } });
      if (!owned) return err("That delivery address could not be found");
      shippingId = owned.id;
    }

    if (!shippingId && street && city) {
      const address = await prisma.address.create({
        data: {
          userId: session.user.id,
          street,
          city,
          state: state || "",
          isDefault: false,
        },
      });
      shippingId = address.id;
    }

    if (hasPrinted && !shippingId) return err("Add a delivery address for your printed copy");

    const hardSubtotal = cart.items
      .filter((item) => item.variant.format === "HARDCOPY")
      .reduce((sum, item) => sum + item.variant.price * item.quantity, 0);
    const softSubtotal = cart.items
      .filter((item) => item.variant.format !== "HARDCOPY")
      .reduce((sum, item) => sum + item.variant.price * item.quantity, 0);
    const subtotal = hardSubtotal + softSubtotal;
    const store = await getPublicStoreSettings();
    const shipping = deliveryFee(hardSubtotal, hasPrinted, store.deliveryFee, store.freeDeliveryFrom);
    const total = subtotal + shipping;
    const orderNumber = generateOrderNumber();

    const order = await prisma.order.create({
      data: {
        orderNumber,
        userId: session.user.id,
        email: session.user.email!,
        phone: typeof phone === "string" ? phone.trim().slice(0, 30) : "",
        subtotal,
        shipping,
        total,
        paymentStatus: "UNPAID",
        shippingAddressId: hasPrinted ? shippingId : null,
        items: {
          create: cart.items.map((item) => ({
            bookId: item.variant.book.id,
            variantId: item.variant.id,
            title: item.variant.book.title,
            price: item.variant.price,
            quantity: item.quantity,
            format: item.variant.format,
            fulfillmentStatus: "PENDING",
          })),
        },
      },
    });

    const reference = `KB-${orderNumber}-${crypto.randomBytes(4).toString("hex")}`;
    const callbackUrl = `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/checkout/callback`;

    const payment = await initializePayment({
      email: session.user.email!,
      amount: total,
      reference,
      metadata: { orderId: order.id },
      callbackUrl,
    });

    if (!payment.status) {
      return err(payment.message || "Payment initiation failed", 400);
    }

    return ok({ authorization_url: payment.data.authorization_url, order });
  } catch (e) {
    console.error(e);
    return err("Something went wrong", 500);
  }
}
