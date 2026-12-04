"use client";

import { useCurrency } from "@/lib/useCurrency";
import { formatPrice, toCurrencyPrice } from "@/lib/price";
import { DeliveryNote } from "./DeliveryNote";

/** Subtotal / delivery / total block shared by the cart, checkout and order pages. Amounts are in naira. */
export default function OrderTotals({ subtotal, shipping, hasPrinted, count, totalLabel = "Total" }: {
  subtotal: number; shipping: number; hasPrinted: boolean; count?: number; totalLabel?: string;
}) {
  const { currency, usdRate } = useCurrency();
  const money = (n: number) => formatPrice(toCurrencyPrice(n, 0, currency, usdRate), currency);
  return (
    <div className="flex flex-col gap-3 text-[15px]">
      <div className="flex justify-between text-ink-muted">
        <span>Subtotal{count !== undefined && ` (${count} ${count === 1 ? "item" : "items"})`}</span>
        <span className="text-ink font-semibold">{money(subtotal)}</span>
      </div>
      {hasPrinted && (
        <div className="flex justify-between text-ink-muted">
          <span>Delivery<span className="block text-[12.5px]">Printed copies, based on destination</span></span>
          <span className="text-ink font-semibold text-right">{shipping === 0 ? "Not included" : money(shipping)}</span>
        </div>
      )}
      {hasPrinted && <DeliveryNote className="text-[12.5px] leading-relaxed text-ink-muted" />}
      <div className="h-px bg-line" />
      <div className="flex justify-between text-[17px] font-bold"><span>{totalLabel}</span><span>{money(subtotal + shipping)}</span></div>
    </div>
  );
}
