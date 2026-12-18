"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, btnDanger, btnPrimary, btnSecondary, btnSm, card, Cover, Empty, Field, Icon, input, naira, PageHeader, Spinner, Status, textarea, useToast } from "@/components/admin/ui";
import { usePathParam } from "@/lib/usePathParam";

type Group = "ship" | "payment" | "done" | "cancelled";
interface Order {
  id: string; orderNumber: string; email: string; phone: string; status: string; paymentStatus: string; paymentReference: string;
  subtotal: number; shipping: number; discount: number; total: number; trackingNumber: string; adminNote: string;
  createdAt: string; updatedAt: string; shippedAt: string | null;
  user: { id: string; name: string; email: string; phone: string } | null;
  shippingAddress: { street: string; city: string; state: string; country: string; zip?: string; phone?: string; fullName?: string } | null;
  items: { id: string; title: string; quantity: number; price: number; format: string; fulfillmentStatus: string; book: { imageUrl: string; slug: string } | null }[];
}
interface Resp { order: Order; group: Group; customer?: { orderCount: number; spent: number } }

const when = (d: string) => new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default function OrderDetail() {
  const id = usePathParam(2);
  const toast = useToast();
  const [data, setData] = useState<Resp | null>(null);
  const [missing, setMissing] = useState(false);
  const [tracking, setTracking] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);

  useEffect(() => {
    if (!id) return;
    api<Resp>(`/api/admin/orders/${id}`)
      .then((d) => { setData(d); setTracking(d.order.trackingNumber); setNote(d.order.adminNote); })
      .catch(() => setMissing(true));
  }, [id]);

  async function act(action: string, extra: Record<string, unknown> = {}, done?: string) {
    setBusy(action);
    try {
      const r = await api<Resp & { emailSent?: boolean }>(`/api/admin/orders/${id}`, { method: "PATCH", json: { action, ...extra } });
      setData((d) => ({ ...r, customer: d?.customer }));
      if (action === "ship") toast(r.emailSent ? "Marked as shipped. The customer has been emailed." : "Marked as shipped. Email isn't set up, so let the customer know yourself.");
      else if (done) toast(done);
    } catch (e) { toast((e as Error).message, "error"); }
    setBusy(null);
    setConfirmCancel(false);
  }

  async function checkPayment() {
    setBusy("check");
    try {
      const r = await api<{ found: boolean; paid?: boolean; message?: string }>(`/api/admin/orders/${id}/check-payment`, { method: "POST" });
      if (r.paid) {
        toast("Payment found. The order is paid and the books have been released.");
        const fresh = await api<Resp>(`/api/admin/orders/${id}`);
        setData(fresh);
      } else toast(r.found ? r.message || "The payment doesn't cover the order." : "No payment for this order on Paystack. The customer probably didn't finish paying.", "error");
    } catch (e) { toast((e as Error).message, "error"); }
    setBusy(null);
  }

  async function saveNote() {
    setBusy("note");
    try {
      await api(`/api/admin/orders/${id}`, { method: "PATCH", json: { adminNote: note } });
      toast("Note saved");
    } catch (e) { toast((e as Error).message, "error"); }
    setBusy(null);
  }

  if (missing) return <Empty icon="search_off" title="Order not found"><Link href="/admin/orders" className="text-primary font-semibold">Back to orders</Link></Empty>;
  if (!data) return <Spinner />;

  const { order: o, group } = data;
  const printed = o.items.filter((i) => i.format === "HARDCOPY");
  const name = o.user?.name || o.shippingAddress?.fullName || "Guest";
  const firstName = name.split(" ")[0];
  const paid = o.paymentStatus === "PAID";
  const cancelled = o.status === "CANCELLED";

  const steps = [
    { label: "Placed", when: when(o.createdAt), state: "done" },
    { label: "Paid", when: paid ? "Confirmed" : "Not confirmed", state: paid ? "done" : cancelled ? "later" : "now" },
    ...(printed.length ? [
      { label: "Shipped", when: o.shippedAt ? when(o.shippedAt) : paid && !cancelled ? "Waiting for you" : "—", state: o.shippedAt || o.status === "DELIVERED" ? "done" : paid && !cancelled ? "now" : "later" },
      { label: "Delivered", when: o.status === "DELIVERED" ? "Done" : "—", state: o.status === "DELIVERED" ? "done" : "later" },
    ] : [{ label: "In library", when: paid ? "Ready to download" : "—", state: paid ? "done" : "later" }]),
  ];
  const bar = { done: "bg-primary", now: "bg-[#f0b44c]", later: "bg-line" } as const;
  const lbl = { done: "text-primary", now: "text-[#9a5b00]", later: "text-ink-muted" } as const;
  const ico = { done: "check_circle", now: "radio_button_checked", later: "radio_button_unchecked" } as const;

  const address = o.shippingAddress ? [o.shippingAddress.fullName || name, o.shippingAddress.street, [o.shippingAddress.city, o.shippingAddress.state, o.shippingAddress.zip].filter(Boolean).join(", "), o.shippingAddress.country].filter(Boolean) : [];

  const primary = cancelled ? null
    : group === "payment" ? <button type="button" className={btnPrimary} disabled={busy === "check"} onClick={checkPayment}><Icon name="sync" />{busy === "check" ? "Checking Paystack…" : "Check payment"}</button>
    : group === "ship" ? <button type="button" className={btnPrimary} disabled={busy === "ship"} onClick={() => act("ship", { trackingNumber: tracking })}><Icon name="local_shipping" />{busy === "ship" ? "Saving…" : "Mark as shipped"}</button>
    : o.status === "SHIPPED" ? <button type="button" className={btnPrimary} disabled={busy === "deliver"} onClick={() => act("deliver", {}, "Marked as delivered.")}><Icon name="where_to_vote" />Mark as delivered</button>
    : null;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        crumbs={[{ label: "Orders", href: "/admin/orders" }, { label: `#${o.orderNumber}` }]}
        title={`Order #${o.orderNumber}`}
        description={`Placed ${when(o.createdAt)} by ${name}`}
        actions={<>
          {printed.length > 0 && address.length > 0 && <button type="button" className={btnSecondary} onClick={() => window.print()}><Icon name="print" />Print packing slip</button>}
          {primary}
        </>}
      />

      <div className="flex flex-wrap gap-5 items-start">
        <div className="flex-[999_1_520px] min-w-0 flex flex-col gap-5">
          <section aria-labelledby="where" className={`${card} p-5 sm:p-6`}>
            <h2 id="where" className="text-[17px] font-bold mb-4">Where this order is</h2>
            <ol className="grid gap-2" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
              {steps.map((s) => (
                <li key={s.label} className="flex flex-col gap-2">
                  <span className={`h-1.5 rounded ${bar[s.state as keyof typeof bar]}`} />
                  <span className={`flex items-center gap-1.5 text-sm font-semibold ${lbl[s.state as keyof typeof lbl]}`}><Icon name={ico[s.state as keyof typeof ico]} fill className="!text-[17px]" />{s.label}</span>
                  <span className="text-[12.5px] text-ink-muted">{s.when}</span>
                </li>
              ))}
            </ol>
            {cancelled ? (
              <p className="mt-4 px-3.5 py-3 bg-tint-2 rounded-[10px] text-sm text-[#3d3a55]">This order was cancelled. If the customer paid, refund them from your Paystack dashboard.</p>
            ) : group === "ship" ? (
              <div className="mt-4 p-3.5 bg-[#fff3df] rounded-[10px] text-sm text-[#6b3f00] leading-relaxed flex flex-col gap-3">
                <p><strong>Next: ship the printed {printed.length > 1 ? "copies" : "copy"}.</strong> {o.items.some((i) => i.format !== "HARDCOPY") && `The softcopy is already in ${firstName}'s library. `}When you mark this as shipped, {firstName} gets an email.</p>
                <Field label="Tracking number" optional help="Sent to the customer with the shipping email.">
                  <input className={`${input} bg-white`} value={tracking} onChange={(e) => setTracking(e.target.value)} placeholder="e.g. GIGL 4471 2290" />
                </Field>
              </div>
            ) : group === "payment" ? (
              <p className="mt-4 px-3.5 py-3 bg-blush rounded-[10px] text-sm text-[#8f0f17] leading-relaxed"><strong>No payment confirmed yet.</strong> Press Check payment to ask Paystack. If the money arrived, the order is marked paid and the books are released, just like a normal checkout.</p>
            ) : o.status === "SHIPPED" ? (
              <p className="mt-4 px-3.5 py-3 bg-tint-2 rounded-[10px] text-sm text-[#3d3a55]">On its way{o.trackingNumber ? ` · tracking ${o.trackingNumber}` : ""}. Mark it delivered when the customer has it.
                <button type="button" onClick={() => act("unship", {}, "Moved back to To ship.")} className="ml-2 font-semibold text-primary hover:underline">Not shipped yet?</button></p>
            ) : null}
          </section>

          <section aria-labelledby="books" className={card}>
            <h2 id="books" className="px-6 pt-5 pb-3 text-[17px] font-bold">Books in this order</h2>
            <ul>
              {o.items.map((i) => {
                const isPrinted = i.format === "HARDCOPY";
                const state = !paid || cancelled ? { tone: "muted" as const, icon: "schedule", text: cancelled ? "Cancelled" : "Waiting for payment" }
                  : !isPrinted ? { tone: "green" as const, icon: "check_circle", text: "In their library" }
                  : o.status === "DELIVERED" ? { tone: "green" as const, icon: "check_circle", text: "Delivered" }
                  : o.status === "SHIPPED" ? { tone: "green" as const, icon: "local_shipping", text: "Shipped" }
                  : { tone: "amber" as const, icon: "inventory_2", text: "To pack" };
                return (
                  <li key={i.id} className="flex flex-wrap items-center gap-4 px-6 py-3.5 border-t border-[#efedf6]">
                    <Cover src={i.book?.imageUrl} className="w-11 h-[62px]" />
                    <div className="flex-[1_1_220px] min-w-0">
                      {i.book?.slug ? <Link href={`/admin/books/${i.book.slug}`} className="text-[15px] font-semibold capitalize hover:text-primary">{i.title.toLowerCase()}</Link> : <p className="text-[15px] font-semibold capitalize">{i.title.toLowerCase()}</p>}
                      <p className="mt-0.5 text-[13.5px] text-ink-muted">{isPrinted ? "Printed copy" : "Softcopy (PDF)"} · {i.quantity} × {naira(i.price)}</p>
                    </div>
                    <Status tone={state.tone} icon={state.icon}>{state.text}</Status>
                    <span className="w-24 text-right font-semibold">{naira(i.price * i.quantity)}</span>
                  </li>
                );
              })}
            </ul>
            <dl className="grid grid-cols-[1fr_auto] gap-y-2 px-6 pt-4 pb-5 border-t border-line text-sm">
              <dt className="text-ink-muted">Books</dt><dd className="text-right">{naira(o.subtotal)}</dd>
              {o.shipping > 0 && <><dt className="text-ink-muted">Delivery (printed copy)</dt><dd className="text-right">{naira(o.shipping)}</dd></>}
              {o.discount > 0 && <><dt className="text-ink-muted">Discount</dt><dd className="text-right">−{naira(o.discount)}</dd></>}
              <dt className="pt-1.5 text-base font-bold">{paid ? "Total paid" : "Total"}</dt><dd className="pt-1.5 text-right text-base font-bold">{naira(o.total)}</dd>
            </dl>
          </section>

          <section aria-labelledby="hist" className={`${card} p-5 sm:p-6`}>
            <h2 id="hist" className="text-[17px] font-bold mb-3.5">History</h2>
            <ul className="flex flex-col gap-3 text-sm">
              {o.status === "DELIVERED" && <li className="flex gap-3"><span className="w-28 shrink-0 text-ink-muted">{when(o.updatedAt)}</span><span>Marked as delivered.</span></li>}
              {o.shippedAt && <li className="flex gap-3"><span className="w-28 shrink-0 text-ink-muted">{when(o.shippedAt)}</span><span>Printed {printed.length > 1 ? "copies" : "copy"} shipped{o.trackingNumber ? ` (tracking ${o.trackingNumber})` : ""}.</span></li>}
              {paid && <li className="flex gap-3"><span className="w-28 shrink-0 text-ink-muted">Paid</span><span>Payment of {naira(o.total)} confirmed by Paystack{o.paymentReference ? ` · ref ${o.paymentReference}` : ""}.</span></li>}
              <li className="flex gap-3"><span className="w-28 shrink-0 text-ink-muted">{when(o.createdAt)}</span><span>Order placed on the website.</span></li>
            </ul>
            <div className="mt-5 flex flex-col gap-2">
              <Field label="Private note" help="Only admins see this.">
                <textarea rows={2} className={textarea} value={note} onChange={(e) => setNote(e.target.value)} placeholder="For example: customer asked for delivery after 5pm" />
              </Field>
              {note !== o.adminNote && <button type="button" className={`${btnSecondary} ${btnSm} self-start`} disabled={busy === "note"} onClick={saveNote}>{busy === "note" ? "Saving…" : "Save note"}</button>}
            </div>
          </section>

          {!cancelled && (
            <div className="flex flex-wrap items-center gap-3">
              {confirmCancel ? (
                <>
                  <span className="text-sm text-ink">Cancel this order? {paid && "Any printed copies go back into stock. Refund the customer in Paystack."}</span>
                  <button type="button" className={`${btnDanger} ${btnSm}`} disabled={busy === "cancel"} onClick={() => act("cancel", {}, "Order cancelled.")}>Yes, cancel order</button>
                  <button type="button" className={`${btnSecondary} ${btnSm}`} onClick={() => setConfirmCancel(false)}>Keep it</button>
                </>
              ) : (
                <button type="button" className="text-sm font-semibold text-secondary hover:underline" onClick={() => setConfirmCancel(true)}>Cancel this order</button>
              )}
            </div>
          )}
        </div>

        <aside className="flex-[1_1_300px] min-w-0 flex flex-col gap-5">
          <section aria-labelledby="cust" className={`${card} p-5`}>
            <h2 id="cust" className="text-[15px] font-bold mb-3.5">Customer</h2>
            <p className="font-semibold">{name}</p>
            {data.customer && <p className="text-[13px] text-ink-muted mt-0.5">{data.customer.orderCount} {data.customer.orderCount === 1 ? "order" : "orders"} · {naira(data.customer.spent)} spent</p>}
            <ul className="mt-3.5 flex flex-col gap-2 text-sm">
              <li className="flex items-center gap-2"><Icon name="mail" className="!text-[18px] text-ink-muted" /><a href={`mailto:${o.email}`} className="text-primary hover:underline break-all">{o.email}</a></li>
              {(o.phone || o.user?.phone) && <li className="flex items-center gap-2"><Icon name="call" className="!text-[18px] text-ink-muted" /><a href={`tel:${o.phone || o.user?.phone}`} className="text-primary hover:underline">{o.phone || o.user?.phone}</a></li>}
            </ul>
            {o.user && <Link href={`/admin/customers?id=${o.user.id}`} className="inline-block mt-3.5 text-[13.5px] font-semibold text-primary hover:underline">View customer</Link>}
          </section>

          {address.length > 0 && (
            <section aria-labelledby="addr" className={`${card} p-5`}>
              <div className="flex items-center justify-between mb-2.5">
                <h2 id="addr" className="text-[15px] font-bold">Ship to</h2>
                <button type="button" className={`${btnSecondary} !h-8 !px-2.5 !text-[13px]`} onClick={() => { navigator.clipboard?.writeText(address.join("\n")); toast("Address copied"); }}><Icon name="content_copy" className="!text-[17px]" />Copy</button>
              </div>
              <address className="not-italic text-sm leading-relaxed text-[#3d3a55]">{address.map((l) => <span key={l} className="block">{l}</span>)}</address>
            </section>
          )}

          <section aria-labelledby="pay" className={`${card} p-5`}>
            <h2 id="pay" className="text-[15px] font-bold mb-3">Payment</h2>
            {paid ? <Status tone="green" icon="check_circle">Paid with Paystack</Status> : <Status tone="red" icon="help">No payment confirmed</Status>}
            {o.paymentReference && (
              <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-[13.5px]">
                <dt className="text-ink-muted">Reference</dt><dd className="font-mono text-[13px] break-all">{o.paymentReference}</dd>
              </dl>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
