/** Customer-facing order status, derived from the stored order + payment state. */
export interface OrderLike {
  status: string;
  paymentStatus: string;
  items: { format: string }[];
}

export function orderStatus(o: OrderLike): { label: string; color: string; done: boolean } {
  const hasPrinted = o.items.some((i) => i.format === "HARDCOPY");
  if (o.status === "CANCELLED") return { label: "Cancelled", color: "#8a86a3", done: true };
  if (o.paymentStatus !== "PAID") return { label: "Awaiting payment", color: "#f59e0b", done: false };
  if (o.status === "DELIVERED") return { label: "Delivered", color: "#127a4a", done: true };
  if (o.status === "SHIPPED") return { label: "On its way", color: "#f59e0b", done: false };
  if (!hasPrinted) return { label: "Completed", color: "#127a4a", done: true };
  return { label: "Processing", color: "#311fa4", done: false };
}

export const shortDate = (d: string | Date) =>
  new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
