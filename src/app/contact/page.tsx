"use client";

import { useState } from "react";

const WHATSAPP = "https://wa.me/2348135672235";
const SOCIAL = [
  ["YouTube", "https://www.youtube.com/@ArkofLightforallNations"],
  ["Facebook", "https://www.facebook.com/arkoflightforallnations"],
  ["Instagram", "https://www.instagram.com/gospelpillars"],
  ["WhatsApp", WHATSAPP],
];

const inputCls = "w-full h-12 px-3.5 rounded-xl border border-line bg-white text-[15px] text-ink placeholder:text-[#8a86a3] outline-none focus:border-primary focus:ring-[3px] focus:ring-tint transition-shadow";

function Info({ icon, label, children }: { icon: string; label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3.5 items-start py-4 border-t border-line first:border-t-0">
      <span className="w-[42px] h-[42px] rounded-xl bg-tint text-primary grid place-items-center shrink-0"><span className="material-symbols-outlined text-[21px]">{icon}</span></span>
      <div className="min-w-0"><span className="block text-[13px] text-ink-muted">{label}</span><div className="font-semibold text-[15.5px] leading-snug">{children}</div></div>
    </div>
  );
}

export default function ContactPage() {
  const [form, setForm] = useState({ name: "", email: "", phone: "", message: "" });
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setError("");
    try {
      const res = await fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      if (!res.ok) { const d = await res.json().catch(() => ({})); setError(d.error || "We couldn't send your message. Please try again."); return; }
      setSent(true);
      setForm({ name: "", email: "", phone: "", message: "" });
    } catch { setError("We couldn't send your message. Check your connection and try again."); }
    finally { setSending(false); }
  }

  return (
    <main className="bg-page text-ink">
      <div className="max-w-[1240px] mx-auto px-4 lg:px-8 pt-6 lg:pt-10 pb-14 lg:pb-24">
        <h1 className="font-display font-extrabold text-[30px] lg:text-[48px] leading-[1.05] tracking-[-0.02em]">Get in touch</h1>
        <p className="mt-2.5 text-[15.5px] lg:text-[17px] text-ink-muted">Questions about an order, a book or ministry? We&apos;d love to hear from you.</p>

        <div className="grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-6 lg:gap-8 mt-6 lg:mt-9 items-start">
          <section className="bg-white border border-line rounded-[20px] p-5 lg:p-8">
            {sent ? (
              <div role="status" className="flex flex-col items-start gap-3 py-6">
                <span className="w-14 h-14 rounded-2xl bg-[#e3f5ec] text-[#127a4a] grid place-items-center"><span className="material-symbols-outlined text-[30px]">check_circle</span></span>
                <h2 className="font-display font-bold text-2xl">Thank you. Your message is on its way.</h2>
                <p className="text-ink-muted">We usually reply within one working day.</p>
                <button type="button" onClick={() => setSent(false)} className="mt-2 font-semibold text-primary">Send another message</button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <h2 className="font-display font-bold text-[22px]">Send us a message</h2>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div><label htmlFor="name" className="block mb-1.5 text-sm font-semibold">Full name</label><input id="name" required autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Your name" className={inputCls} /></div>
                  <div><label htmlFor="email" className="block mb-1.5 text-sm font-semibold">Email</label><input id="email" type="email" required autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" className={inputCls} /></div>
                </div>
                <div>
                  <label htmlFor="phone" className="block mb-1.5 text-sm font-semibold">Phone <span className="font-normal text-ink-muted">(optional)</span></label>
                  <input id="phone" type="tel" autoComplete="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+234 800 000 0000" className={inputCls} />
                </div>
                <div>
                  <label htmlFor="message" className="block mb-1.5 text-sm font-semibold">Message</label>
                  <textarea id="message" required value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="How can we help?" className={`${inputCls} h-36 py-3 resize-y`} />
                </div>
                {error && <p role="alert" className="rounded-xl bg-blush text-secondary px-3.5 py-3 text-sm">{error}</p>}
                <div><button type="submit" disabled={sending} className="h-[50px] w-full sm:w-auto px-6 rounded-xl bg-primary text-white font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#25168a] disabled:opacity-60"><span className="material-symbols-outlined text-[20px]">send</span>{sending ? "Sending…" : "Send message"}</button></div>
                <p className="text-[13.5px] text-ink-muted">We usually reply within one working day.</p>
              </form>
            )}
          </section>

          <div className="flex flex-col gap-4">
            <section className="bg-white border border-line rounded-[20px] p-5 lg:p-6">
              <h2 className="font-display font-bold text-xl mb-1">Reach us directly</h2>
              <Info icon="call" label="Call"><a href="tel:+2348135672235" className="hover:text-primary">+234 813 567 2235</a></Info>
              <Info icon="mail" label="Email"><a href="mailto:info@kairosbookshop.org" className="hover:text-primary break-all">info@kairosbookshop.org</a></Info>
              <Info icon="location_on" label="Visit">180 Freedom Way, after Renee Supermarket, off Admiralty Way, Lekki Phase 1, Lagos</Info>
              <div className="flex flex-wrap gap-x-4 gap-y-2 pt-4 border-t border-line text-sm font-semibold">
                {SOCIAL.map(([l, u]) => <a key={l} href={u} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">{l}</a>)}
              </div>
            </section>
            <section className="relative overflow-hidden bg-ink-deep text-white rounded-[20px] p-6 lg:p-[26px]">
              <div aria-hidden="true" className="absolute inset-0 pointer-events-none" style={{ background: "radial-gradient(300px 220px at 100% 0%, rgba(219,50,51,0.35), transparent 60%)" }} />
              <div className="relative flex flex-col gap-3">
                <span className="material-symbols-outlined text-[30px] text-rose">volunteer_activism</span>
                <h2 className="font-display font-bold text-[22px]">Need prayer?</h2>
                <p className="text-[15px] leading-relaxed text-lilac">Our team is here to pray with you and support you spiritually.</p>
                <a href={WHATSAPP} target="_blank" rel="noopener noreferrer" className="self-start h-[46px] px-[18px] rounded-xl bg-white text-ink-deep font-semibold inline-flex items-center gap-2 hover:bg-tint"><span className="material-symbols-outlined text-[20px]">chat</span>WhatsApp us</a>
              </div>
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}
