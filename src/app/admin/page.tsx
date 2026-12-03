"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { orderStatus } from "@/lib/orders";
import { ago, btnPrimary, btnSecondary, btnSm, card, Cover, Empty, Icon, naira, plural, Spinner } from "@/components/admin/ui";

type Period = "7" | "30" | "year";
interface Stats { revenue: number; orders: number; softcopies: number; printed: number }
interface Data {
  attention: { toShip: number; unpaid: number; missingPdf: number; unanswered: number; oldestUnansweredAt: string | null; lowStock: number };
  stats: { current: Stats; previous: Stats };
  series: { label: string; value: number }[];
  latest: { id: string; orderNumber: string; email: string; total: number; status: string; paymentStatus: string; user: { name: string } | null; items: { format: string; quantity: number }[] }[];
  bestSellers: { bookId: string; title: string; sold: number; revenue: number; imageUrl: string; slug: string }[];
}

const periods: { id: Period; label: string; compare: string }[] = [
  { id: "7", label: "Last 7 days", compare: "the 7 days before" },
  { id: "30", label: "Last 30 days", compare: "the 30 days before" },
  { id: "year", label: "This year", compare: "the same time last year" },
];

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function itemsLabel(items: { format: string; quantity: number }[]) {
  const printed = items.filter((i) => i.format === "HARDCOPY").reduce((s, i) => s + i.quantity, 0);
  const soft = items.filter((i) => i.format !== "HARDCOPY").reduce((s, i) => s + i.quantity, 0);
  return [printed && `${printed} printed`, soft && plural(soft, "softcopy", "softcopies")].filter(Boolean).join(", ");
}

/** Plain-language label for the admin: what happens next with this order. */
function nextStep(o: Data["latest"][number]) {
  if (o.status === "CANCELLED") return { text: "Cancelled", tone: "text-ink-muted" };
  if (o.paymentStatus !== "PAID") return { text: "Payment not confirmed", tone: "text-secondary" };
  const printed = o.items.some((i) => i.format === "HARDCOPY");
  if (printed && !["SHIPPED", "DELIVERED"].includes(o.status)) return { text: "Ready to ship", tone: "text-[#9a5b00]" };
  return { text: printed ? orderStatus(o).label : "In their library", tone: "text-[#157347]" };
}

function Delta({ now, before, money }: { now: number; before: number; money?: boolean }) {
  if (before === 0 && now === 0) return <p className="mt-1.5 text-[12.5px] text-ink-muted">No sales in either period</p>;
  if (before === 0) return <p className="mt-1.5 text-[12.5px] text-[#157347] flex items-center gap-1"><Icon name="trending_up" className="!text-[16px]" />New this period</p>;
  const diff = now - before;
  const up = diff >= 0;
  const text = money ? `${Math.abs(Math.round((diff / before) * 100))}% ${up ? "more" : "less"}` : `${Math.abs(diff).toLocaleString()} ${up ? "more" : "fewer"}`;
  return <p className={`mt-1.5 text-[12.5px] flex items-center gap-1 ${up ? "text-[#157347]" : "text-[#9a5b00]"}`}><Icon name={up ? "trending_up" : "trending_down"} className="!text-[16px]" />{text}</p>;
}

export default function AdminHome() {
  const { data: session } = useSession();
  const [period, setPeriod] = useState<Period>("30");
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    fetch(`/api/admin?period=${period}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => { if (live) { setData(d); setFailed(false); } })
      .catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [period]);

  const today = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  const p = periods.find((x) => x.id === period)!;

  if (failed && !data) return <Empty icon="cloud_off" title="Couldn't load your dashboard">Check your connection and refresh the page.</Empty>;
  if (!data) return <Spinner />;

  const a = data.attention;
  const todos = [
    a.toShip > 0 && { icon: "local_shipping", tone: "amber", title: `${plural(a.toShip, "printed order")} ${a.toShip === 1 ? "is" : "are"} waiting to ship`, text: "They are paid. Pack them, then mark each one as shipped so the customer gets an update.", action: "Ship orders", href: "/admin/orders?group=ship" },
    a.unpaid > 0 && { icon: "credit_card_off", tone: "red", title: `${plural(a.unpaid, "order")} ${a.unpaid === 1 ? "has" : "have"} no confirmed payment`, text: "From the last 14 days. Some customers don't finish paying; check Paystack in case the money arrived.", action: "Check payments", href: "/admin/orders?group=payment" },
    a.missingPdf > 0 && { icon: "picture_as_pdf", tone: "red", title: `${plural(a.missingPdf, "book")} ${a.missingPdf === 1 ? "is" : "are"} on sale without a PDF`, text: "People who buy these softcopies get nothing to download. Upload the files or hide the books.", action: "Fix books", href: "/admin/books?tab=attention" },
    a.unanswered > 0 && { icon: "mail", tone: "indigo", title: `${plural(a.unanswered, "message")} ${a.unanswered === 1 ? "is" : "are"} waiting for a reply`, text: a.oldestUnansweredAt ? `The oldest came in ${ago(a.oldestUnansweredAt)}.` : "", action: "Open messages", href: "/admin/contact" },
    a.lowStock > 0 && { icon: "inventory_2", tone: "amber", title: `${plural(a.lowStock, "printed book")} ${a.lowStock === 1 ? "is" : "are"} running low`, text: "5 copies or fewer left. Restock, or set the stock to 0 to stop selling printed copies.", action: "See books", href: "/admin/books?format=printed" },
  ].filter(Boolean) as { icon: string; tone: "amber" | "red" | "indigo"; title: string; text: string; action: string; href: string }[];
  const tile = { amber: "bg-[#fff3df] text-[#9a5b00]", red: "bg-blush text-secondary", indigo: "bg-tint text-primary" };

  const max = Math.max(...data.series.map((s) => s.value), 1);
  const peak = data.series.reduce((m, s) => (s.value > m.value ? s : m), data.series[0] ?? { label: "", value: 0 });
  const { current: c, previous: prev } = data.stats;
  const tickEvery = Math.max(1, Math.ceil(data.series.length / 5));

  return (
    <div className="flex flex-col gap-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[13.5px] text-ink-muted mb-1.5">{today}</p>
          <h1 className="font-display font-bold text-[26px] lg:text-[32px] tracking-[-0.02em]">{greeting()}, {session?.user?.name?.split(" ")[0] || "Admin"}</h1>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <a href="/" target="_blank" rel="noopener" className={btnSecondary}><Icon name="open_in_new" />View store</a>
          <Link href="/admin/books/new" className={btnPrimary}><Icon name="add" />Add a book</Link>
        </div>
      </header>

      <section aria-labelledby="todo" className={card}>
        <div className="flex items-baseline justify-between gap-3 px-6 pt-5 pb-3">
          <h2 id="todo" className="text-[17px] font-bold">Needs your attention</h2>
          <span className="text-[13px] text-ink-muted">{todos.length ? plural(todos.length, "thing") + " to do" : ""}</span>
        </div>
        {todos.length === 0 ? (
          <div className="flex items-center gap-3 px-6 py-5 border-t border-[#efedf6] text-[15px]">
            <span className="w-[42px] h-[42px] rounded-xl bg-[#e6f4ec] text-[#157347] grid place-items-center"><Icon name="check" /></span>
            You&apos;re all caught up. Nothing needs doing right now.
          </div>
        ) : (
          <ul>
            {todos.map((t) => (
              <li key={t.title} className="flex flex-wrap items-center gap-4 px-6 py-4 border-t border-[#efedf6]">
                <span className={`w-[42px] h-[42px] rounded-xl grid place-items-center shrink-0 ${tile[t.tone]}`}><Icon name={t.icon} /></span>
                <div className="flex-[1_1_300px] min-w-0">
                  <p className="text-[15px] font-semibold">{t.title}</p>
                  {t.text && <p className="mt-0.5 text-[13.5px] text-ink-muted leading-relaxed">{t.text}</p>}
                </div>
                <Link href={t.href} className={`${btnSecondary} !h-[38px]`}>{t.action}<Icon name="arrow_forward" className="!text-[18px]" /></Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="sales" className={`${card} px-5 sm:px-6 pt-5 pb-6`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="sales" className="text-[17px] font-bold">Sales</h2>
          <div role="group" aria-label="Period" className="inline-flex p-[3px] bg-tint-2 rounded-[10px]">
            {periods.map((x) => (
              <button key={x.id} type="button" aria-pressed={period === x.id} onClick={() => setPeriod(x.id)} className={`h-[34px] px-3.5 rounded-lg text-[13px] font-semibold transition-colors ${period === x.id ? "bg-white text-ink shadow-[0_1px_3px_rgba(26,24,48,0.12)]" : "text-ink-muted"}`}>{x.label}</button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 mt-5 border border-[#efedf6] rounded-xl overflow-hidden">
          {[
            { label: "Revenue", value: naira(c.revenue), d: <Delta now={c.revenue} before={prev.revenue} money /> },
            { label: "Paid orders", value: c.orders.toLocaleString(), d: <Delta now={c.orders} before={prev.orders} /> },
            { label: "Softcopies sold", value: c.softcopies.toLocaleString(), d: <Delta now={c.softcopies} before={prev.softcopies} /> },
            { label: "Printed copies sold", value: c.printed.toLocaleString(), d: <Delta now={c.printed} before={prev.printed} /> },
          ].map((s, i) => (
            <div key={s.label} className={`px-[18px] py-4 ${i % 2 ? "border-l border-[#efedf6]" : ""} ${i > 1 ? "border-t lg:border-t-0 border-[#efedf6]" : ""} ${i === 2 ? "lg:border-l" : ""}`}>
              <p className="text-[13px] text-ink-muted">{s.label}</p>
              <p className="mt-1.5 font-display text-[22px] lg:text-[26px] font-bold tracking-[-0.01em]">{s.value}</p>
              {s.d}
            </div>
          ))}
        </div>
        <p className="mt-2 text-[12.5px] text-ink-muted">Compared with {p.compare}. Only paid orders count.</p>

        <div className="mt-6">
          <div className="flex justify-between text-[12.5px] text-ink-muted mb-2">
            <span>Revenue {period === "year" ? "per month" : "per day"}</span>
            {peak.value > 0 && <span>Best: {naira(peak.value)} on {peak.label}</span>}
          </div>
          <div role="img" aria-label={`Revenue ${period === "year" ? "per month" : "per day"}, ${p.label.toLowerCase()}`} className="h-40 flex items-end gap-[3px] sm:gap-1.5 border-b border-line">
            {data.series.map((s) => (
              <span key={s.label} title={`${s.label}: ${naira(s.value)}`} className={`flex-1 rounded-t ${s === peak && s.value > 0 ? "bg-primary" : "bg-lilac"}`} style={{ height: `${Math.max(s.value ? 3 : 1, (s.value / max) * 100)}%` }} />
            ))}
          </div>
          <div className="flex justify-between text-xs text-ink-muted mt-2">
            {data.series.filter((_, i) => i % tickEvery === 0 || i === data.series.length - 1).map((s) => <span key={s.label}>{s.label}</span>)}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section aria-labelledby="latest" className={card}>
          <div className="flex justify-between items-baseline px-6 pt-5 pb-2">
            <h2 id="latest" className="text-[17px] font-bold">Latest orders</h2>
            <Link href="/admin/orders?group=all" className="text-[13.5px] font-semibold text-primary hover:underline">All orders</Link>
          </div>
          {data.latest.length === 0 ? <Empty icon="receipt_long" title="No orders yet" /> : (
            <ul className="pb-2">
              {data.latest.map((o) => {
                const s = nextStep(o);
                return (
                  <li key={o.id}>
                    <Link href={`/admin/orders/${o.id}`} className="flex items-center gap-3.5 px-6 py-3 border-t border-[#efedf6] hover:bg-page">
                      <span className="flex-1 min-w-0">
                        <span className="block text-[14.5px] font-semibold truncate">{o.user?.name || o.email}</span>
                        <span className="block text-[13px] text-ink-muted mt-0.5">#{o.orderNumber} · {itemsLabel(o.items)}</span>
                      </span>
                      <span className="text-right">
                        <span className="block text-[14.5px] font-semibold">{naira(o.total)}</span>
                        <span className={`block text-[12.5px] font-semibold mt-0.5 ${s.tone}`}>{s.text}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="best" className={card}>
          <div className="flex justify-between items-baseline px-6 pt-5 pb-2">
            <h2 id="best" className="text-[17px] font-bold">Best sellers · {p.label.toLowerCase()}</h2>
            <Link href="/admin/books?sort=best" className="text-[13.5px] font-semibold text-primary hover:underline">All books</Link>
          </div>
          {data.bestSellers.length === 0 ? <Empty icon="auto_stories" title="No sales in this period" /> : (
            <ol className="pb-2">
              {data.bestSellers.map((b, i) => (
                <li key={b.bookId} className="flex items-center gap-3.5 px-6 py-2.5 border-t border-[#efedf6]">
                  <span className="w-4 text-[13px] font-semibold text-[#6e6a88]">{i + 1}</span>
                  <Cover src={b.imageUrl} className="w-[34px] h-12" />
                  <Link href={`/admin/books/${b.slug}`} className="flex-1 min-w-0 text-[14.5px] font-semibold capitalize truncate hover:text-primary">{b.title.toLowerCase()}</Link>
                  <span className="text-right">
                    <span className="block text-[14.5px] font-semibold">{b.sold} sold</span>
                    <span className="block text-[12.5px] text-ink-muted">{naira(b.revenue)}</span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
      <Link href="/admin/books#homepage" className={`${btnSecondary} ${btnSm} self-start`}><Icon name="star" className="!text-[18px]" />Manage homepage picks</Link>
    </div>
  );
}
