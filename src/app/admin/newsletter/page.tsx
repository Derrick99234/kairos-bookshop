"use client";

import { useEffect, useState } from "react";
import { api, btnPrimary, btnSecondary, btnSm, card, Empty, Icon, input, PageHeader, Pager, SearchBox, shortDate, Spinner, Status, useToast } from "@/components/admin/ui";

interface Sub { id: string; email: string; subscribed: boolean; createdAt: string }
interface Resp { subscribers: Sub[]; total: number; page: number; pages: number; stats: { subscribed: number; unsubscribed: number; newThisMonth: number } }

export default function NewsletterPage() {
  const toast = useToast();
  const [show, setShow] = useState("subscribed");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Resp | null>(null);
  const [copied, setCopied] = useState<number | null>(null);
  const [reload, setReload] = useState(0);

  const query = new URLSearchParams({ show, page: String(page), ...(q.trim() && { q: q.trim() }) }).toString();
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => api<Resp>(`/api/admin/newsletter?${query}`).then((d) => live && setData(d)).catch((e) => toast(e.message, "error")), q ? 250 : 0);
    return () => { live = false; clearTimeout(t); };
  }, [query, q, reload, toast]);

  async function copyAll() {
    try {
      const { emails } = await api<{ emails: string[] }>("/api/admin/newsletter?emails=all");
      await navigator.clipboard.writeText(emails.join(", "));
      setCopied(emails.length);
      toast(`${emails.length.toLocaleString()} emails copied. Paste them into your email tool.`);
    } catch (e) { toast((e as Error).message || "Couldn't copy. Use Export instead.", "error"); }
  }

  async function setSubscribed(s: Sub, subscribed: boolean) {
    try {
      await api(`/api/admin/newsletter/${s.id}`, { method: "PATCH", json: { subscribed } });
      toast(subscribed ? `${s.email} subscribed again` : `${s.email} unsubscribed`);
      setReload((n) => n + 1);
    } catch (e) { toast((e as Error).message, "error"); }
  }

  const st = data?.stats;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Newsletter"
        description="People who signed up on the website to hear about new books and posts."
        actions={<>
          <button type="button" className={btnSecondary} onClick={copyAll}><Icon name={copied !== null ? "check" : "content_copy"} />{copied !== null ? `${copied.toLocaleString()} emails copied` : "Copy all emails"}</button>
          <a href={`/api/admin/newsletter?${query}&export=csv`} className={btnPrimary}><Icon name="download" />Export to spreadsheet</a>
        </>}
      />

      {st && (
        <dl className={`${card} grid grid-cols-3 overflow-hidden`}>
          {[["Subscribed", st.subscribed], ["Joined this month", st.newThisMonth], ["Unsubscribed", st.unsubscribed]].map(([k, v], i) => (
            <div key={k} className={`px-4 sm:px-5 py-4 ${i ? "border-l border-[#efedf6]" : ""}`}><dt className="text-[13px] text-ink-muted">{k}</dt><dd className="mt-1.5 font-display text-2xl font-bold">{Number(v).toLocaleString()}</dd></div>
          ))}
        </dl>
      )}

      <div className="flex gap-3 items-start px-4 py-3.5 bg-white border border-line rounded-xl text-sm text-[#3d3a55] leading-relaxed">
        <Icon name="info" className="text-primary shrink-0" />
        <span><strong className="text-ink">To send a newsletter,</strong> export this list or copy the emails into your email tool (Mailchimp, Brevo or Gmail). Only send to people marked Subscribed.</span>
      </div>

      <div className="flex flex-wrap gap-2.5">
        <SearchBox value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search by email" className="flex-[1_1_280px]" />
        <select aria-label="Show" value={show} onChange={(e) => { setShow(e.target.value); setPage(1); }} className={`${input} !w-auto`}>
          <option value="subscribed">Subscribed</option><option value="unsubscribed">Unsubscribed</option><option value="all">Everyone</option>
        </select>
      </div>

      <div className={`${card} overflow-hidden`}>
        {!data ? <Spinner /> : data.subscribers.length === 0 ? <Empty icon="campaign" title="No one here yet" /> : (
          <>
            <ul>
              {data.subscribers.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 border-b border-[#efedf6] text-sm">
                  <span className="flex-[1_1_240px] min-w-0 font-medium break-all">{s.email}</span>
                  <span className="w-28 text-[#3d3a55]">{shortDate(s.createdAt)}</span>
                  <Status tone={s.subscribed ? "green" : "muted"} className="w-28">{s.subscribed ? "Subscribed" : "Unsubscribed"}</Status>
                  <button type="button" className={`${btnSecondary} ${btnSm}`} onClick={() => setSubscribed(s, !s.subscribed)}>{s.subscribed ? "Unsubscribe" : "Resubscribe"}</button>
                </li>
              ))}
            </ul>
            <Pager page={data.page} pages={data.pages} total={data.total} shown={data.subscribers.length} noun="people" onPage={setPage} />
          </>
        )}
      </div>
    </div>
  );
}
