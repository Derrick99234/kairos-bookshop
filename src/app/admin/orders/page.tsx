"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api, btnPrimary, btnSecondary, btnSm, card, Cover, Empty, Icon, input, naira, PageHeader, Pager, plural, SearchBox, shortDate, Spinner, Status, Tabs, useToast } from "@/components/admin/ui";

type Group = "ship" | "payment" | "done" | "cancelled" | "all";
interface Order {
  id: string; orderNumber: string; email: string; total: number; status: string; paymentStatus: string; createdAt: string; trackingNumber: string;
  user: { name: string; email: string } | null;
  items: { id: string; title: string; quantity: number; format: string; book: { imageUrl: string } | null }[];
}
interface Resp { orders: Order[]; total: number; page: number; pages: number; counts: Record<Group, number> }

const HINTS: Record<Group, { title: string; text: string; icon: string }> = {
  ship: { icon: "local_shipping", title: "Paid orders with printed copies.", text: "Pack each one, then press Mark as shipped. The customer gets an email with the update." },
  payment: { icon: "credit_card_off", title: "The customer went to Paystack, but no payment is confirmed yet.", text: "Press Check payment to ask Paystack. If the money arrived, the books are released straight away." },
  done: { icon: "task_alt", title: "Paid and delivered.", text: "Softcopies are in the customer's library; printed copies have been shipped." },
  cancelled: { icon: "block", title: "Cancelled orders.", text: "Nothing more to do here. Refunds are made from your Paystack dashboard." },
  all: { icon: "list", title: "Every order, newest first.", text: "Use the search and filters to find one." },
};

function groupOf(o: Order): Exclude<Group, "all"> {
  if (o.status === "CANCELLED") return "cancelled";
  if (o.paymentStatus !== "PAID") return "payment";
  if (o.items.some((i) => i.format === "HARDCOPY") && !["SHIPPED", "DELIVERED"].includes(o.status)) return "ship";
  return "done";
}

function step(o: Order) {
  const g = groupOf(o);
  if (g === "ship") return { text: "Ready to ship", tone: "amber" as const };
  if (g === "payment") return { text: "Check Paystack", tone: "red" as const };
  if (g === "cancelled") return { text: "Cancelled", tone: "muted" as const };
  if (o.status === "SHIPPED") return { text: "Shipped", tone: "green" as const };
  if (o.status === "DELIVERED") return { text: "Delivered", tone: "green" as const };
  return { text: "In their library", tone: "green" as const };
}

function itemsLabel(items: Order["items"]) {
  const printed = items.filter((i) => i.format === "HARDCOPY").reduce((s, i) => s + i.quantity, 0);
  const soft = items.filter((i) => i.format !== "HARDCOPY").reduce((s, i) => s + i.quantity, 0);
  return [printed && `${printed} printed`, soft && plural(soft, "softcopy", "softcopies")].filter(Boolean).join(", ");
}

export default function OrdersPage() {
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const [group, setGroup] = useState<Group>((params.get("group") as Group) || "ship");
  const [q, setQ] = useState(params.get("q") || "");
  const [date, setDate] = useState("");
  const [format, setFormat] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Resp | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  const query = new URLSearchParams({ group, page: String(page), ...(q.trim() && { q: q.trim() }), ...(date && { date }), ...(format && { format }) }).toString();

  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      api<Resp>(`/api/admin/orders?${query}`).then((d) => live && setData(d)).catch((e) => toast(e.message, "error"));
    }, q ? 250 : 0);
    return () => { live = false; clearTimeout(t); };
  }, [query, q, reload, toast]);

  const pickGroup = (g: Group) => { setGroup(g); setPage(1); router.replace(`/admin/orders?group=${g}`, { scroll: false }); };

  async function ship(o: Order) {
    setBusy(o.id);
    try {
      const r = await api<{ emailSent?: boolean }>(`/api/admin/orders/${o.id}`, { method: "PATCH", json: { action: "ship" } });
      toast(r.emailSent ? `#${o.orderNumber} marked as shipped. The customer has been emailed.` : `#${o.orderNumber} marked as shipped. Email isn't set up, so tell the customer yourself.`);
      setReload((n) => n + 1);
    } catch (e) { toast((e as Error).message, "error"); }
    setBusy(null);
  }

  async function checkPayment(o: Order) {
    setBusy(o.id);
    try {
      const r = await api<{ found: boolean; paid?: boolean; message?: string }>(`/api/admin/orders/${o.id}/check-payment`, { method: "POST" });
      if (r.paid) { toast(`Payment found for #${o.orderNumber}. The books have been released.`); setReload((n) => n + 1); }
      else if (r.found) toast(r.message || "A payment was found but it doesn't cover the order.", "error");
      else toast(`No payment on Paystack for #${o.orderNumber}. The customer probably didn't finish paying.`, "error");
    } catch (e) { toast((e as Error).message, "error"); }
    setBusy(null);
  }

  const counts = data?.counts;
  const hint = HINTS[group];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Orders"
        description="Softcopies go to the customer's library as soon as payment is confirmed. Printed copies need you to pack and ship them."
        actions={<a href={`/api/admin/orders?${query}&export=csv`} className={btnSecondary}><Icon name="download" />Export to spreadsheet</a>}
      />

      <Tabs
        label="Order groups"
        value={group}
        onChange={pickGroup}
        tabs={[
          { id: "ship", label: "To ship", count: counts?.ship, urgent: true },
          { id: "payment", label: "Payment not confirmed", count: counts?.payment, urgent: true },
          { id: "done", label: "Completed", count: counts?.done },
          { id: "cancelled", label: "Cancelled", count: counts?.cancelled },
          { id: "all", label: "All orders", count: counts?.all },
        ]}
      />

      <div className="flex gap-3 items-start px-4 py-3.5 bg-white border border-line rounded-xl text-sm text-[#3d3a55] leading-relaxed">
        <Icon name={hint.icon} className="text-[#9a5b00] shrink-0" />
        <span><strong className="text-ink">{hint.title}</strong> {hint.text}</span>
      </div>

      <div className="flex flex-wrap gap-2.5">
        <SearchBox value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search by order number, name or email" className="flex-[1_1_280px]" />
        <select aria-label="Date range" value={date} onChange={(e) => { setDate(e.target.value); setPage(1); }} className={`${input} !w-auto`}>
          <option value="">Any date</option><option value="today">Today</option><option value="week">Last 7 days</option><option value="30">Last 30 days</option><option value="year">This year</option>
        </select>
        <select aria-label="Format" value={format} onChange={(e) => { setFormat(e.target.value); setPage(1); }} className={`${input} !w-auto`}>
          <option value="">All formats</option><option value="printed">Has printed copies</option><option value="soft">Softcopies only</option>
        </select>
      </div>

      <div className={`${card} overflow-hidden`}>
        {!data ? <Spinner /> : data.orders.length === 0 ? (
          <Empty icon={group === "ship" ? "inventory" : "receipt_long"} title={group === "ship" && !q ? "Nothing to ship" : "No orders here"}>
            {group === "ship" && !q ? "Paid orders with printed copies will appear here." : "Try another tab, or clear the search."}
          </Empty>
        ) : (
          <>
            {/* Table on wide screens */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full min-w-[860px] border-collapse text-sm">
                <thead>
                  <tr className="text-left text-[12.5px] font-semibold text-ink-muted border-b border-line">
                    <th className="px-4 py-3">Order</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Books</th><th className="px-4 py-3">Total</th><th className="px-4 py-3">Payment</th><th className="px-4 py-3">Next step</th><th className="px-4 py-3"><span className="sr-only">Action</span></th>
                  </tr>
                </thead>
                <tbody>
                  {data.orders.map((o) => {
                    const s = step(o);
                    const g = groupOf(o);
                    return (
                      <tr key={o.id} className="border-b border-[#efedf6] last:border-0 hover:bg-page/60">
                        <td className="px-4 py-3.5"><Link href={`/admin/orders/${o.id}`} className="font-semibold text-primary hover:underline">#{o.orderNumber}</Link><span className="block text-[12.5px] text-ink-muted mt-0.5">{shortDate(o.createdAt)}</span></td>
                        <td className="px-4 py-3.5"><span className="block font-semibold">{o.user?.name || "Guest"}</span><span className="block text-[12.5px] text-ink-muted mt-0.5">{o.email}</span></td>
                        <td className="px-4 py-3.5">
                          <span className="flex items-center gap-2.5">
                            <span className="flex">{o.items.slice(0, 3).map((i, n) => <span key={i.id} className={n ? "-ml-2.5" : ""}><Cover src={i.book?.imageUrl} className="w-7 h-10 border-2 border-white" /></span>)}</span>
                            <span className="text-[13px] text-[#3d3a55]">{itemsLabel(o.items)}</span>
                          </span>
                        </td>
                        <td className="px-4 py-3.5 font-semibold whitespace-nowrap">{naira(o.total)}</td>
                        <td className="px-4 py-3.5">{o.paymentStatus === "PAID" ? <Status tone="green" icon="check_circle">Paid</Status> : <Status tone="red" icon="help">Not confirmed</Status>}</td>
                        <td className="px-4 py-3.5"><Status tone={s.tone}>{s.text}</Status></td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          {g === "ship" ? <button type="button" disabled={busy === o.id} onClick={() => ship(o)} className={`${btnPrimary} ${btnSm}`}>{busy === o.id ? "Saving…" : "Mark as shipped"}</button>
                            : g === "payment" ? <button type="button" disabled={busy === o.id} onClick={() => checkPayment(o)} className={`${btnSecondary} ${btnSm}`}>{busy === o.id ? "Checking…" : "Check payment"}</button>
                            : <Link href={`/admin/orders/${o.id}`} className={`${btnSecondary} ${btnSm}`}>View</Link>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {/* Cards on phones */}
            <ul className="md:hidden">
              {data.orders.map((o) => {
                const s = step(o);
                return (
                  <li key={o.id}>
                    <Link href={`/admin/orders/${o.id}`} className="flex justify-between gap-3 px-4 py-3.5 border-b border-[#efedf6]">
                      <span className="min-w-0">
                        <span className="block text-[14.5px] font-semibold truncate">{o.user?.name || o.email}</span>
                        <span className="block text-[12.5px] text-ink-muted mt-0.5">#{o.orderNumber} · {itemsLabel(o.items)}</span>
                      </span>
                      <span className="text-right shrink-0">
                        <span className="block text-[14.5px] font-semibold">{naira(o.total)}</span>
                        <Status tone={s.tone} className="!text-[12.5px]">{s.text}</Status>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            <Pager page={data.page} pages={data.pages} total={data.total} shown={data.orders.length} noun="orders" onPage={setPage} />
          </>
        )}
      </div>
    </div>
  );
}
