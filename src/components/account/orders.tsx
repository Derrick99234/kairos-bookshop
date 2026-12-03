"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useCurrency } from "@/lib/useCurrency";
import { formatPrice, toCurrencyPrice } from "@/lib/price";
import { orderStatus, shortDate } from "@/lib/orders";
import { StatusDot } from "./AccountShell";

export interface OrderItem {
  id: string; bookId: string; title: string; price: number; quantity: number; format: string; fulfillmentStatus: string;
  book: { slug: string; imageUrl: string } | null;
}
export interface Order {
  id: string; orderNumber: string; status: string; paymentStatus: string; createdAt: string;
  subtotal: number; shipping: number; total: number; phone?: string; paymentReference?: string;
  items: OrderItem[];
  shippingAddress: { label?: string; street: string; city: string; state: string; country?: string } | null;
}

export function useOrders() {
  const { status } = useSession();
  const [orders, setOrders] = useState<Order[] | null>(null);
  useEffect(() => {
    if (status !== "authenticated") return;
    fetch("/api/orders").then((r) => r.json()).then((d) => setOrders(Array.isArray(d) ? d : [])).catch(() => setOrders([]));
  }, [status]);
  return orders;
}

/** Softcopies the customer can download, newest purchase first, one per book. */
export function libraryFrom(orders: Order[]) {
  const seen = new Set<string>();
  const out: OrderItem[] = [];
  for (const o of orders) {
    if (o.paymentStatus !== "PAID" || o.status === "CANCELLED") continue;
    for (const i of o.items) {
      if (i.format === "HARDCOPY" || i.fulfillmentStatus !== "DOWNLOADABLE" || seen.has(i.bookId)) continue;
      seen.add(i.bookId);
      out.push(i);
    }
  }
  return out;
}

function Covers({ items, size = 38 }: { items: OrderItem[]; size?: number }) {
  return (
    <span className="flex">
      {items.slice(0, 3).map((i, n) => i.book?.imageUrl
        ? <img key={i.id} src={i.book.imageUrl} alt="" style={{ width: size, marginLeft: n ? -12 : 0 }} className="aspect-[3/4.2] object-cover rounded-[3px] border-2 border-white shadow-[0_4px_10px_-4px_rgba(26,14,110,0.35)]" />
        : <span key={i.id} style={{ width: size, marginLeft: n ? -12 : 0 }} className="aspect-[3/4.2] rounded-[3px] border-2 border-white bg-tint-2" />)}
    </span>
  );
}

const itemCount = (o: Order) => o.items.reduce((n, i) => n + i.quantity, 0);

export function OrdersList({ orders }: { orders: Order[] }) {
  const { currency, usdRate } = useCurrency();
  const money = (n: number) => formatPrice(toCurrencyPrice(n, 0, currency, usdRate), currency);
  return (
    <>
      {/* Desktop table */}
      <div className="hidden md:block bg-white border border-line rounded-[20px] overflow-hidden">
        <div className="grid grid-cols-[140px_120px_minmax(0,1fr)_110px_160px_24px] gap-4 px-[22px] py-3.5 text-[12.5px] font-semibold tracking-[0.06em] uppercase text-ink-muted">
          <span>Order</span><span>Date</span><span>Items</span><span>Total</span><span>Status</span><span />
        </div>
        {orders.map((o) => {
          const st = orderStatus(o);
          const n = itemCount(o);
          return (
            <Link key={o.id} href={`/account/orders/${o.id}`} className="grid grid-cols-[140px_120px_minmax(0,1fr)_110px_160px_24px] gap-4 items-center px-[22px] py-4 border-t border-line hover:bg-page transition-colors">
              <b className="text-[15px] truncate">{o.orderNumber}</b>
              <span className="text-sm text-ink-muted">{shortDate(o.createdAt)}</span>
              <span className="flex items-center gap-3 min-w-0"><Covers items={o.items} /><span className="text-sm text-ink-muted">{n} {n === 1 ? "item" : "items"}</span></span>
              <b className="text-[15px]">{money(o.total)}</b>
              <StatusDot {...st} />
              <span className="material-symbols-outlined text-[22px] text-ink-muted">chevron_right</span>
            </Link>
          );
        })}
      </div>
      {/* Mobile list */}
      <ul className="md:hidden">
        {orders.map((o) => {
          const st = orderStatus(o);
          const n = itemCount(o);
          return (
            <li key={o.id}>
              <Link href={`/account/orders/${o.id}`} className="flex gap-3.5 items-center py-4 border-b border-line">
                <Covers items={o.items} size={34} />
                <div className="flex-1 min-w-0">
                  <b className="block text-[15px]">{o.orderNumber}</b>
                  <span className="text-[13px] text-ink-muted">{shortDate(o.createdAt)} · {n} {n === 1 ? "item" : "items"} · {money(o.total)}</span>
                  <div className="mt-1"><StatusDot {...st} /></div>
                </div>
                <span className="material-symbols-outlined text-[22px] text-ink-muted">chevron_right</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

export function LibraryTile({ item }: { item: OrderItem }) {
  return (
    <div className="flex flex-col gap-2.5 min-w-0">
      <Link href={item.book ? `/books/${item.book.slug}` : "#"} className="bg-tint-2 rounded-[14px] p-[18px] grid place-items-center">
        {item.book?.imageUrl
          ? <img src={item.book.imageUrl} alt="" className="w-full max-w-[110px] aspect-[3/4.2] object-cover rounded-[3px_6px_6px_3px] shadow-[0_8px_20px_-8px_rgba(26,14,110,0.35)]" />
          : <span className="w-full max-w-[110px] aspect-[3/4.2] rounded bg-white" />}
      </Link>
      <b className="text-[14.5px] leading-[1.3] capitalize line-clamp-2">{item.title.toLowerCase()}</b>
      <a href={`/api/download/${item.id}`} className="h-10 rounded-xl border border-line bg-white font-semibold text-sm inline-flex items-center justify-center gap-1.5 hover:border-primary">
        <span className="material-symbols-outlined text-[20px]">download</span>Download PDF
      </a>
    </div>
  );
}
