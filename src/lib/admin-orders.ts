import type { Prisma } from "@prisma/client";

/**
 * The order groups the admin works through. Paid orders become CONFIRMED (see lib/fulfil.ts);
 * printed copies then move to SHIPPED and DELIVERED as the admin updates them.
 */
export type OrderGroup = "ship" | "payment" | "done" | "cancelled" | "all";

export const ORDER_GROUPS: OrderGroup[] = ["ship", "payment", "done", "cancelled", "all"];

export function orderGroupWhere(group: OrderGroup): Prisma.OrderWhereInput {
  switch (group) {
    case "ship":
      return { paymentStatus: "PAID", status: { in: ["PENDING", "CONFIRMED", "PROCESSING"] }, items: { some: { format: "HARDCOPY" } } };
    case "payment":
      return { paymentStatus: { not: "PAID" }, status: { not: "CANCELLED" } };
    case "done":
      return {
        paymentStatus: "PAID",
        status: { not: "CANCELLED" },
        OR: [{ status: { in: ["SHIPPED", "DELIVERED"] } }, { items: { none: { format: "HARDCOPY" } } }],
      };
    case "cancelled":
      return { status: "CANCELLED" };
    default:
      return {};
  }
}

/** Which group an order sits in, for labelling a single order. */
export function groupOf(o: { status: string; paymentStatus: string; items: { format: string }[] }): Exclude<OrderGroup, "all"> {
  if (o.status === "CANCELLED") return "cancelled";
  if (o.paymentStatus !== "PAID") return "payment";
  const printed = o.items.some((i) => i.format === "HARDCOPY");
  if (printed && !["SHIPPED", "DELIVERED"].includes(o.status)) return "ship";
  return "done";
}

/** Paid, not cancelled — the orders that count as sales. */
export const SALE_WHERE: Prisma.OrderWhereInput = { paymentStatus: "PAID", status: { not: "CANCELLED" } };
