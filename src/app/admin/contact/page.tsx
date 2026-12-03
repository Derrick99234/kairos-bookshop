"use client";

import { useEffect, useState } from "react";
import { api, btnPrimary, btnSecondary, btnSm, card, Empty, Icon, PageHeader, shortDate, Spinner, textarea, useToast } from "@/components/admin/ui";

interface Msg { id: string; name: string; email: string; phone: string; message: string; replied: boolean; createdAt: string }
interface Resp { inquiries: Msg[]; counts: { waiting: number; answered: number } }

export default function MessagesPage() {
  const toast = useToast();
  const [tab, setTab] = useState<"waiting" | "answered">("waiting");
  const [data, setData] = useState<Resp | null>(null);
  const [selId, setSelId] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    let live = true;
    api<Resp>(`/api/admin/contact?replied=${tab === "answered"}`).then((d) => {
      if (!live) return;
      setData(d);
      setSelId((cur) => (d.inquiries.some((m) => m.id === cur) ? cur : d.inquiries[0]?.id ?? null));
    }).catch((e) => toast(e.message, "error"));
    return () => { live = false; };
  }, [tab, reload, toast]);

  const sel = data?.inquiries.find((m) => m.id === selId) ?? null;

  async function send() {
    if (!sel || !reply.trim()) return;
    setBusy(true);
    try {
      await api(`/api/admin/contact/${sel.id}`, { method: "POST", json: { message: reply } });
      toast(`Reply sent to ${sel.email}`);
      setReply("");
      setReload((n) => n + 1);
    } catch (e) { toast((e as Error).message, "error"); }
    setBusy(false);
  }

  async function toggle() {
    if (!sel) return;
    try {
      await api(`/api/admin/contact/${sel.id}`, { method: "PATCH", json: { replied: !sel.replied } });
      toast(sel.replied ? "Moved back to waiting" : "Marked as answered");
      setReload((n) => n + 1);
    } catch (e) { toast((e as Error).message, "error"); }
  }

  const tabBtn = (id: "waiting" | "answered", label: string) => (
    <button type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`h-[46px] px-2.5 -mb-px border-b-2 text-[13.5px] font-semibold ${tab === id ? "border-primary text-primary" : "border-transparent text-ink-muted"}`}>{label}</button>
  );

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Messages" description="Sent through the contact form on the website. Replies go to the sender's email." />

      <div className={`${card} overflow-hidden flex flex-wrap min-h-[560px]`}>
        <section aria-label="Inbox" className={`flex-[1_1_320px] min-w-0 border-r border-line flex-col ${mobileOpen ? "hidden md:flex" : "flex"}`}>
          <div role="tablist" aria-label="Message groups" className="flex gap-1 px-3 border-b border-line">
            {tabBtn("waiting", `Waiting for reply${data ? ` (${data.counts.waiting})` : ""}`)}
            {tabBtn("answered", "Answered")}
          </div>
          {!data ? <Spinner /> : data.inquiries.length === 0 ? (
            <Empty icon={tab === "waiting" ? "mark_email_read" : "inbox"} title={tab === "waiting" ? "No messages waiting" : "Nothing answered yet"}>{tab === "waiting" ? "You've replied to everyone." : undefined}</Empty>
          ) : (
            <ul className="overflow-y-auto">
              {data.inquiries.map((m) => (
                <li key={m.id}>
                  <button type="button" onClick={() => { setSelId(m.id); setMobileOpen(true); setReply(""); }} className={`w-full text-left px-4 py-3.5 border-b border-[#efedf6] ${m.id === selId ? "bg-tint" : "bg-white hover:bg-page"}`}>
                    <span className="flex justify-between gap-2"><span className={`text-[14.5px] truncate ${m.replied ? "font-medium" : "font-bold"}`}>{m.name}</span><span className="text-[12.5px] text-ink-muted whitespace-nowrap">{shortDate(m.createdAt)}</span></span>
                    <span className="block mt-1 text-[13.5px] text-ink-muted truncate">{m.message.replace(/\s+/g, " ")}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="msg" className={`flex-[999_1_460px] min-w-0 flex-col ${mobileOpen ? "flex" : "hidden md:flex"}`}>
          {!sel ? <Empty icon="mail" title="Choose a message" /> : (
            <>
              <div className="flex flex-wrap justify-between items-start gap-3 px-5 sm:px-6 py-5 border-b border-line">
                <div className="min-w-0">
                  <button type="button" onClick={() => setMobileOpen(false)} className="md:hidden mb-2 flex items-center gap-1 text-[13.5px] font-semibold text-primary"><Icon name="arrow_back" className="!text-[18px]" />All messages</button>
                  <h2 id="msg" className="text-lg font-bold">{sel.name}</h2>
                  <p className="mt-1 text-[13.5px] text-ink-muted break-all">{sel.email}{sel.phone && ` · ${sel.phone}`} · {shortDate(sel.createdAt)}</p>
                </div>
                <button type="button" className={`${btnSecondary} ${btnSm}`} onClick={toggle}><Icon name={sel.replied ? "mark_email_unread" : "done"} className="!text-[18px]" />{sel.replied ? "Move back to waiting" : "Mark as answered"}</button>
              </div>
              <div className="px-5 sm:px-6 py-6 flex-1 text-[15px] leading-relaxed whitespace-pre-line">{sel.message}</div>
              <div className="mx-5 sm:mx-6 mb-6 border border-[#d9d5ea] rounded-xl overflow-hidden focus-within:border-primary">
                <label htmlFor="reply" className="block px-3.5 py-2.5 text-[12.5px] font-semibold text-ink-muted bg-page border-b border-line">Reply to {sel.email}</label>
                <textarea id="reply" rows={5} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write your reply…" className={`${textarea} !border-0 !rounded-none !ring-0`} />
                <div className="flex flex-wrap justify-between items-center gap-2.5 px-3.5 py-2.5 border-t border-[#efedf6]">
                  <span className="text-[12.5px] text-ink-muted">Sent by email. The message is then marked answered.</span>
                  <span className="flex gap-2">
                    <a href={`mailto:${sel.email}?subject=${encodeURIComponent("Re: your message to Kairos Bookshop")}`} className={`${btnSecondary} ${btnSm}`}>Use my email app</a>
                    <button type="button" className={`${btnPrimary} ${btnSm}`} disabled={busy || !reply.trim()} onClick={send}><Icon name="send" className="!text-[18px]" />{busy ? "Sending…" : "Send reply"}</button>
                  </span>
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
