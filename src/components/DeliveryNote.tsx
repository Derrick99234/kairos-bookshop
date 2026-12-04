import Link from "next/link";

/** The store's delivery-fee policy, shown wherever printed-copy delivery is mentioned. */
export const DELIVERY_NOTE = "Delivery fees are calculated based on the delivery destination. Please contact our customer support team for further enquiries.";

/** The delivery-fee policy with "customer support team" linking to the Contact page. */
export function DeliveryNote({ className = "", linkClassName = "font-semibold text-primary underline underline-offset-2 hover:no-underline" }: { className?: string; linkClassName?: string }) {
  return (
    <p className={className}>
      Delivery fees are calculated based on the delivery destination. Please contact our{" "}
      <Link href="/contact" className={linkClassName}>customer support team</Link> for further enquiries.
    </p>
  );
}
