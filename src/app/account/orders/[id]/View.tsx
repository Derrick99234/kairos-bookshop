"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/session";
import { useCurrency } from "@/lib/useCurrency";
import { formatPrice, toCurrencyPrice } from "@/lib/price";
import { orderStatus, shortDate } from "@/lib/orders";
import { formatName } from "@/components/BookCard";
import AccountShell, { Panel, StatusDot } from "@/components/account/AccountShell";
import OrderTotals from "@/components/OrderTotals";
import type { Order } from "@/components/account/orders";
import { usePathParam } from "@/lib/usePathParam";

const WHATSAPP = "https://wa.me/2348135672235";

function Tracker({ order }: { order: Order }) {
  const steps = ["Paid", "Shipped", "Delivered"];
  const current = order.status === "DELIVERED" ? 2 : order.status === "SHIPPED" ? 1 : 0;
  return (
    <ol className="flex gap-2">
      {steps.map((s, i) => {
        const done = i <= current;
        return (
          <li key={s} className="flex-1 flex flex-col gap-2.5">
            <div className="flex items-center gap-2">
              <span className={`w-7 h-7 rounded-full grid place-items-center shrink-0 ${done ? "bg-primary text-white" : "border-2 border-line text-[#8a86a3]"}`}>
                <span className="material-symbols-outlined text-[16px]">{i < current || (i === current && i === 2) ? "check" : i === current ? (i === 0 ? "check" : "local_shipping") : "radio_button_unchecked"}</span>
              </span>
              {i < steps.length - 1 && <span className={`flex-1 h-[3px] rounded-full ${i < current ? "bg-primary" : "bg-line"}`} />}
            </div>
            <b className={`text-[14.5px] ${done ? "text-ink" : "text-ink-muted"}`}>{s}</b>
          </li>
        );
      })}
    </ol>
  );
}

export default function OrderDetailPage() {
  const params = { id: usePathParam(2) };
  const router = useRouter();
  const { status: authStatus } = useSession();
  const { currency, usdRate } = useCurrency();
  const [order, setOrder] = useState<Order | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (authStatus !== "authenticated" || !params?.id) return;
    fetch(`/api/orders/${params.id}`).then((r) => (r.ok ? r.json() : Promise.reject())).then(setOrder).catch(() => router.push("/account/orders"));
  }, [params?.id, router, authStatus]);

  async function cancelOrder() {
    if (!order || !confirm("Cancel this order? You can place a new one any time.")) return;
    setCancelling(true);
    setError("");
    try {
      const res = await fetch(`/api/orders/${order.id}/status`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: "CANCELLED" }) });
      if (!res.ok) { const d = await res.json().catch(() => ({})); setError(d.error || "We couldn't cancel this order."); return; }
      setOrder({ ...order, status: "CANCELLED" });
    } finally { setCancelling(false); }
  }

  if (!order) {
    return <AccountShell title="Order" back={{ href: "/account/orders", label: "All orders" }}><div className="h-80 rounded-[20px] bg-tint-2 animate-pulse" /></AccountShell>;
  }

  const st = orderStatus(order);
  const printed = order.items.filter((i) => i.format === "HARDCOPY");
  const paid = order.paymentStatus === "PAID";
  const count = order.items.reduce((n, i) => n + i.quantity, 0);
  const money = (n: number) => formatPrice(toCurrencyPrice(n, 0, currency, usdRate), currency);
  const a = order.shippingAddress;

  return (
    <AccountShell title={`Order ${order.orderNumber}`} sub={`Placed on ${shortDate(order.createdAt)} · ${count} ${count === 1 ? "item" : "items"}`} back={{ href: "/account/orders", label: "All orders" }}>
      <div className="grid xl:grid-cols-[minmax(0,1fr)_320px] gap-4 lg:gap-5 items-start">
        <div className="flex flex-col gap-4">
          {printed.length > 0 && paid && order.status !== "CANCELLED" && (
            <Panel className="flex flex-col gap-[22px]">
              <div className="flex justify-between items-center gap-3"><h2 className="font-display font-bold text-xl">Printed copy delivery</h2><StatusDot {...st} /></div>
              <Tracker order={order} />
            </Panel>
          )}
          {!paid && order.status !== "CANCELLED" && (
            <div className="flex gap-3 items-start rounded-2xl bg-[#fff7e6] border border-[#f5d48a] p-4 text-[14.5px]">
              <span className="material-symbols-outlined text-[#b7791f]">schedule</span>
              <div className="flex-1"><b className="block">Payment not received</b>This order hasn&apos;t been paid for, so nothing has been sent yet.</div>
            </div>
          )}
          <Panel>
            <div className="flex justify-between items-center gap-3 mb-1.5"><h2 className="font-display font-bold text-xl">Items</h2>{!(printed.length > 0 && paid) && <StatusDot {...st} />}</div>
            <ul>
              {order.items.map((i) => {
                const isPrinted = i.format === "HARDCOPY";
                const ready = !isPrinted && i.fulfillmentStatus === "DOWNLOADABLE";
                return (
                  <li key={i.id} className="flex flex-wrap sm:flex-nowrap gap-4 items-center py-4 border-t border-line first:border-t-0">
                    {i.book?.imageUrl ? <img src={i.book.imageUrl} alt="" className="w-14 aspect-[3/4.2] object-cover rounded-[3px_6px_6px_3px] shrink-0 shadow-[0_8px_20px_-8px_rgba(26,14,110,0.35)]" /> : <span className="w-14 aspect-[3/4.2] rounded bg-tint-2 shrink-0" />}
                    <div className="flex-1 min-w-0">
                      {i.book ? <Link href={`/books/${i.book.slug}`} className="block font-semibold text-[15.5px] capitalize hover:text-primary">{i.title.toLowerCase()}</Link> : <b className="block text-[15.5px] capitalize">{i.title.toLowerCase()}</b>}
                      <span className={`text-[13.5px] ${ready ? "text-[#127a4a] font-semibold" : "text-ink-muted"}`}>
                        {formatName(i.format)} · {ready ? "ready to read" : `${i.quantity} × ${money(i.price)}`}
                      </span>
                    </div>
                    <div className="flex items-center gap-4 ml-auto">
                      <b>{money(i.price * i.quantity)}</b>
                      {ready && <a href={`/api/download/${i.id}`} className="h-[42px] px-3.5 rounded-xl border border-line bg-white font-semibold text-sm inline-flex items-center gap-1.5 hover:border-primary"><span className="material-symbols-outlined text-[20px]">download</span>Download</a>}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Panel>
        </div>

        <div className="flex flex-col gap-4">
          {a && (
            <Panel className="!p-[22px]">
              <h2 className="font-display font-bold text-lg mb-2.5">Delivery address</h2>
              <p className="text-[14.5px] text-ink-muted leading-relaxed">{a.street}<br />{a.city}, {a.state}{a.country ? <><br />{a.country}</> : null}{order.phone ? <><br />{order.phone}</> : null}</p>
            </Panel>
          )}
          <Panel className="!p-[22px] flex flex-col gap-3">
            <h2 className="font-display font-bold text-lg">Payment</h2>
            <OrderTotals subtotal={order.subtotal} shipping={order.shipping} hasPrinted={printed.length > 0} totalLabel={paid ? "Total paid" : "Total"} />
            <p className="text-[13.5px] text-ink-muted">{paid ? "Paid via Paystack" : order.status === "CANCELLED" ? "Cancelled before payment" : "Awaiting payment"}</p>
          </Panel>
          {order.status === "PENDING" && !paid && (
            <div className="flex flex-col gap-2">
              {error && <p role="alert" className="rounded-xl bg-blush text-secondary px-3.5 py-3 text-sm">{error}</p>}
              <button type="button" onClick={cancelOrder} disabled={cancelling} className="h-12 rounded-xl border border-line bg-white font-semibold text-secondary hover:border-secondary disabled:opacity-60">{cancelling ? "Cancelling…" : "Cancel order"}</button>
            </div>
          )}
          <Panel className="!p-5 flex gap-3">
            <span className="material-symbols-outlined text-[24px] text-primary">support_agent</span>
            <div><b className="block text-[15px]">Need help with this order?</b><a href={WHATSAPP} target="_blank" rel="noopener noreferrer" className="font-semibold text-[14.5px] text-primary">WhatsApp us</a></div>
          </Panel>
        </div>
      </div>
    </AccountShell>
  );
}
