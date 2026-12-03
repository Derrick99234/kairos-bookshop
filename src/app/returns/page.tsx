import type { Metadata } from "next";
import InfoPage, { InfoSection } from "@/components/InfoPage";

export const metadata: Metadata = {
  title: "Returns & Refunds | Kairos Bookshop",
};

export default function Returns() {
  return (
    <InfoPage current="/returns" title="Returns & refunds">
      <InfoSection title="Return policy">
        <p>We want you to be completely satisfied with your purchase. If you are not satisfied, you may return eligible items within 14 days of delivery for a refund or exchange.</p>
      </InfoSection>
      <InfoSection title="Condition requirements">
        <p>Books must be returned in their original condition — unmarked, undamaged, and with all accompanying materials. Items showing signs of wear or damage may be refused.</p>
      </InfoSection>
      <InfoSection title="Non-returnable items">
        <ul className="list-disc pl-6 flex flex-col gap-1.5">
          <li>Digital or downloadable products</li>
          <li>Damaged or used items beyond minor inspection</li>
          <li>Items returned after 14-day window</li>
        </ul>
      </InfoSection>
      <InfoSection title="Refund process">
        <p>Once we receive and inspect your return, we will notify you of the approval or rejection. Approved refunds will be processed within 5–7 business days to your original payment method. Shipping costs are non-refundable.</p>
      </InfoSection>
      <InfoSection title="How to start a return">
        <p>Email us at <a href="mailto:info@kairosbookshop.org" className="text-primary font-medium">info@kairosbookshop.org</a> with your order number and reason for return. We will provide a return address and further instructions.</p>
      </InfoSection>
    </InfoPage>
  );
}
