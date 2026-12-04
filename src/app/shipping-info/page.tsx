import type { Metadata } from "next";
import InfoPage, { InfoSection } from "@/components/InfoPage";
import { DeliveryNote } from "@/components/DeliveryNote";

export const metadata: Metadata = {
  title: "Shipping Information | Kairos Bookshop",
};

const RATES = [
  ["Lagos Metro", "1–2 business days", "₦1,500"],
  ["South-West Nigeria", "2–4 business days", "₦2,500"],
  ["Other Nigerian States", "3–7 business days", "₦3,500"],
  ["International", "7–21 business days", "Calculated at checkout"],
];

export default function ShippingInfo() {
  return (
    <InfoPage current="/shipping-info" title="Shipping information">
      <InfoSection title="Delivery areas">
        <p>We currently ship to all 36 states in Nigeria, including the Federal Capital Territory. International shipping is available on select titles — please contact us for a quote.</p>
      </InfoSection>
      <InfoSection title="Processing time">
        <p>Orders are processed within 1–3 business days after payment confirmation. You will receive a notification once your order has been shipped.</p>
      </InfoSection>
      <InfoSection title="Shipping rates & delivery times">
        <DeliveryNote className="mb-4 px-4 py-3 rounded-xl bg-tint-2 text-[15px] leading-relaxed text-ink" />
        <div className="rounded-2xl border border-line bg-white overflow-hidden text-[15px]">
          {RATES.map(([area, time, price], i) => (
            <div key={area} className={`grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_180px_200px] gap-x-3 gap-y-0.5 px-[18px] py-3.5 ${i ? "border-t border-line" : ""}`}>
              <b className="text-ink">{area}</b>
              <span className="order-3 sm:order-none col-span-2 sm:col-span-1 text-[13.5px] sm:text-[15px] text-ink-muted">{time}</span>
              <span className="text-right font-semibold text-ink">{price}</span>
            </div>
          ))}
        </div>
      </InfoSection>
      <div className="flex gap-3 rounded-[14px] bg-tint-2 px-[18px] py-4 text-[15px]">
        <span className="material-symbols-outlined text-[22px] text-primary">download</span>
        <p><b className="text-ink">Softcopies never need shipping.</b> They go to your library the moment you pay.</p>
      </div>
      <InfoSection title="Order tracking">
        <p>A tracking number will be provided once your order is dispatched. You can track your order status from your account dashboard.</p>
      </InfoSection>
      <InfoSection title="Delivery issues">
        <p>If your order has not arrived within the estimated timeframe, please contact our support team at <a href="mailto:info@kairosbookshop.org" className="text-primary font-medium">info@kairosbookshop.org</a> or call <a href="tel:+2348135672235" className="text-primary font-medium">+234 813 567 2235</a>.</p>
      </InfoSection>
    </InfoPage>
  );
}
