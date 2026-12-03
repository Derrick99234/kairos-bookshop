"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, btnPrimary, btnSecondary, card, Empty, Icon, initials, input, naira, PageHeader, Pager, SearchBox, shortDate, Spinner, useToast } from "@/components/admin/ui";

interface Row { id: string; name: string; email: string; phone: string; createdAt: string; orders: number; spent: number; lastOrderAt: string | null }
interface Resp { customers: Row[]; total: number; page: number; pages: number; stats: { totalCustomers: number; newThisMonth: number; repeat: number; avgSpend: number } }
interface Profile { customer: { id: string; name: string; email: string; phone: string; createdAt: string }; orders: number; spent: number; library: number; recent: { id: string; orderNumber: string; total: number; createdAt: string; status: string; paymentStatus: string }[] }

export default function CustomersPage() {
  const params = useSearchParams();
  const toast = useToast();
  const [show, setShow] = useState("all");
  const [q, setQ] = useState(params.get("q") || "");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Resp | null>(null);
  const [selected, setSelected] = useState<string | null>(params.get("id"));
  const [profile, setProfile] = useState<Profile | null>(null);
  const [sending, setSending] = useState(false);

  const query = new URLSearchParams({ show, page: String(page), ...(q.trim() && { q: q.trim() }) }).toString();
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => api<Resp>(`/api/admin/customers?${query}`).then((d) => {
      if (!live) return;
      setData(d);
      setSelected((s) => s ?? d.customers[0]?.id ?? null);
    }).catch((e) => toast(e.message, "error")), q ? 250 : 0);
    return () => { live = false; clearTimeout(t); };
  }, [query, q, toast]);

  useEffect(() => {
    if (!selected) return;
    let live = true;
    api<Profile>(`/api/admin/customers/${selected}`).then((p) => live && setProfile(p)).catch(() => live && setProfile(null));
    return () => { live = false; };
  }, [selected]);

  async function resend() {
    if (!profile) return;
    setSending(true);
    try {
      const r = await api<{ sent: number; email: string }>(`/api/admin/customers/${profile.customer.id}/resend-downloads`, { method: "POST" });
      toast(`Sent ${r.sent} download ${r.sent === 1 ? "link" : "links"} to ${r.email}.`);
    } catch (e) { toast((e as Error).message, "error"); }
    setSending(false);
  }

  const s = data?.stats;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Customers"
        description="Everyone with an account on the shop."
        actions={<a href={`/api/admin/customers?${query}&export=csv`} className={btnSecondary}><Icon name="download" />Export to spreadsheet</a>}
      />

      {s && (
        <dl className={`${card} grid grid-cols-2 lg:grid-cols-4 overflow-hidden`}>
          {[["Customers", s.totalCustomers.toLocaleString()], ["Joined this month", s.newThisMonth.toLocaleString()], ["Bought more than once", s.repeat.toLocaleString()], ["Average spend", naira(s.avgSpend)]].map(([k, v], i) => (
            <div key={k} className={`px-5 py-4 ${i % 2 ? "border-l border-[#efedf6]" : ""} ${i > 1 ? "border-t lg:border-t-0 border-[#efedf6]" : ""} ${i === 2 ? "lg:border-l" : ""}`}>
              <dt className="text-[13px] text-ink-muted">{k}</dt><dd className="mt-1.5 font-display text-2xl font-bold">{v}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="flex flex-wrap gap-5 items-start">
        <section aria-label="Customer list" className="flex-[999_1_520px] min-w-0 flex flex-col gap-3">
          <div className="flex flex-wrap gap-2.5">
            <SearchBox value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search by name, email or phone" className="flex-[1_1_240px]" />
            <select aria-label="Show" value={show} onChange={(e) => { setShow(e.target.value); setPage(1); }} className={`${input} !w-auto`}>
              <option value="all">All customers</option><option value="repeat">Bought more than once</option><option value="new">Joined this month</option><option value="none">No orders yet</option>
            </select>
          </div>
          <div className={`${card} overflow-hidden`}>
            {!data ? <Spinner /> : data.customers.length === 0 ? <Empty icon="group" title="No customers match" /> : (
              <>
                <ul>
                  {data.customers.map((c) => {
                    const on = c.id === selected;
                    return (
                      <li key={c.id}>
                        <button type="button" onClick={() => setSelected(c.id)} aria-current={on ? "true" : undefined} className={`w-full grid grid-cols-[1fr_auto] sm:grid-cols-[minmax(0,1fr)_70px_100px_110px] items-center gap-3 px-4 py-3 border-b border-[#efedf6] text-left text-sm ${on ? "bg-tint" : "hover:bg-page"}`}>
                          <span className="flex items-center gap-3 min-w-0">
                            <span aria-hidden="true" className="w-9 h-9 rounded-full bg-tint text-primary grid place-items-center text-[13px] font-bold shrink-0">{initials(c.name)}</span>
                            <span className="min-w-0"><span className="block font-semibold truncate">{c.name}</span><span className="block text-[12.5px] text-ink-muted truncate">{c.email}</span></span>
                          </span>
                          <span className="hidden sm:block">{c.orders} {c.orders === 1 ? "order" : "orders"}</span>
                          <span className="font-semibold text-right sm:text-left">{naira(c.spent)}</span>
                          <span className="hidden sm:block text-[#3d3a55]">{c.lastOrderAt ? shortDate(c.lastOrderAt) : "No orders yet"}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <Pager page={data.page} pages={data.pages} total={data.total} shown={data.customers.length} noun="customers" onPage={setPage} />
              </>
            )}
          </div>
        </section>

        <aside aria-labelledby="who" className={`${card} flex-[1_1_320px] min-w-0 p-5 sm:p-[22px] flex flex-col gap-[18px] lg:sticky lg:top-6`}>
          {!profile ? <p className="text-sm text-ink-muted">Choose a customer to see their details.</p> : (
            <>
              <div className="flex gap-3.5 items-center">
                <span aria-hidden="true" className="w-[52px] h-[52px] rounded-full bg-primary text-white grid place-items-center text-lg font-bold">{initials(profile.customer.name)}</span>
                <div className="min-w-0"><h2 id="who" className="text-lg font-bold truncate">{profile.customer.name}</h2><p className="text-[13px] text-ink-muted">Customer since {new Date(profile.customer.createdAt).toLocaleDateString("en-GB", { month: "short", year: "numeric" })}</p></div>
              </div>
              <ul className="flex flex-col gap-2 text-sm">
                <li className="flex gap-2 items-center"><Icon name="mail" className="!text-[18px] text-ink-muted" /><a href={`mailto:${profile.customer.email}`} className="text-primary hover:underline break-all">{profile.customer.email}</a></li>
                {profile.customer.phone && <li className="flex gap-2 items-center"><Icon name="call" className="!text-[18px] text-ink-muted" /><a href={`tel:${profile.customer.phone}`} className="text-primary hover:underline">{profile.customer.phone}</a></li>}
              </ul>
              <dl className="grid grid-cols-3 gap-2.5 text-center">
                {[["Paid orders", profile.orders.toLocaleString()], ["Spent", naira(profile.spent)], ["Softcopies", profile.library.toLocaleString()]].map(([k, v]) => (
                  <div key={k} className="px-1.5 py-3 bg-page rounded-xl"><dt className="text-xs text-ink-muted">{k}</dt><dd className="mt-1 font-bold">{v}</dd></div>
                ))}
              </dl>
              <div>
                <h3 className="text-sm font-bold mb-2">Recent orders</h3>
                {profile.recent.length === 0 ? <p className="text-[13.5px] text-ink-muted">No orders yet.</p> : (
                  <ul>
                    {profile.recent.map((o) => (
                      <li key={o.id} className="flex justify-between gap-2 py-2.5 border-t border-[#efedf6] text-[13.5px]">
                        <Link href={`/admin/orders/${o.id}`} className="font-semibold text-primary hover:underline">#{o.orderNumber}</Link>
                        <span className="text-ink-muted">{shortDate(o.createdAt)}{o.paymentStatus !== "PAID" && o.status !== "CANCELLED" ? " · unpaid" : o.status === "CANCELLED" ? " · cancelled" : ""}</span>
                        <span className="font-semibold">{naira(o.total)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="flex flex-col gap-2.5 border-t border-[#efedf6] pt-4">
                <a href={`mailto:${profile.customer.email}`} className={btnPrimary}><Icon name="mail" />Email customer</a>
                <button type="button" className={btnSecondary} disabled={sending || profile.library === 0} onClick={resend}><Icon name="forward_to_inbox" />{sending ? "Sending…" : "Resend download links"}</button>
                <p className="text-[12.5px] text-ink-muted leading-snug">{profile.library === 0 ? "They don't own any softcopies yet." : "Use this when someone can't find their softcopies. It emails a fresh link for every book in their library."}</p>
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
