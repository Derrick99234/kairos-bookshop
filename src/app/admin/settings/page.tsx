"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useCurrency } from "@/lib/useCurrency";
import { api, btnPrimary, btnSecondary, card, Field, Icon, input, naira, Notice, PageHeader, Spinner, Status, useToast } from "@/components/admin/ui";

interface Settings {
  profile: { name: string; email: string; phone: string; image: string };
  usingStarterPassword: boolean;
  integrations: { paystackPublicKey: string; paystackSecretKeySet: boolean; paystackMode: string; smtpHost: string; smtpPort: string; smtpUser: string; smtpFrom: string; smtpPassSet: boolean; gaTrackingId: string; fbPixelId: string };
  pricing: { usdRate: number; deliveryFee: number; freeDeliveryFrom: number };
}

const SECTIONS = [
  { id: "profile", label: "Your profile", icon: "person" },
  { id: "password", label: "Password", icon: "key" },
  { id: "pricing", label: "Prices and delivery", icon: "currency_exchange" },
  { id: "payments", label: "Payments", icon: "credit_card" },
  { id: "email", label: "Emails to customers", icon: "forward_to_inbox" },
  { id: "analytics", label: "Visitor tracking", icon: "monitoring" },
];

function Section({ id, title, help, badge, children }: { id: string; title: string; help?: string; badge?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`h-${id}`} className={`${card} p-5 sm:p-6 flex flex-col gap-4 scroll-mt-24`}>
      <div className="flex flex-wrap justify-between items-start gap-3">
        <div><h2 id={`h-${id}`} className="text-[17px] font-bold">{title}</h2>{help && <p className="mt-1 text-[12.5px] text-ink-muted leading-snug max-w-[60ch]">{help}</p>}</div>
        {badge}
      </div>
      {children}
    </section>
  );
}

const strength = (pw: string) => {
  if (!pw) return null;
  if (pw.length < 10) return { text: "Too short — use at least 10 characters", ok: false };
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z0-9]/].filter((r) => r.test(pw)).length;
  return pw.length >= 14 || kinds >= 3 ? { text: "Strong password", ok: true } : { text: "OK — longer is stronger", ok: true };
};

export default function SettingsPage() {
  const toast = useToast();
  const { usdRate: liveRate } = useCurrency();
  const [s, setS] = useState<Settings | null>(null);
  const [profile, setProfile] = useState({ name: "", email: "" });
  const [pw, setPw] = useState({ current: "", next: "", again: "" });
  const [pricing, setPricing] = useState({ usdRate: "", deliveryFee: "", freeDeliveryFrom: "" });
  const [pay, setPay] = useState({ paystackPublicKey: "", paystackSecretKey: "" });
  const [replacingKeys, setReplacingKeys] = useState(false);
  const [mail, setMail] = useState({ smtpFrom: "", smtpHost: "", smtpPort: "", smtpUser: "", smtpPass: "" });
  const [track, setTrack] = useState({ gaTrackingId: "", fbPixelId: "" });
  const [busy, setBusy] = useState<string | null>(null);
  const [active, setActive] = useState("profile");

  const load = () => api<Settings>("/api/admin/settings").then((d) => {
    setS(d);
    setProfile({ name: d.profile.name, email: d.profile.email });
    setPricing({ usdRate: String(d.pricing.usdRate), deliveryFee: String(d.pricing.deliveryFee), freeDeliveryFrom: d.pricing.freeDeliveryFrom ? String(d.pricing.freeDeliveryFrom) : "" });
    setPay({ paystackPublicKey: d.integrations.paystackPublicKey, paystackSecretKey: "" });
    setMail({ smtpFrom: d.integrations.smtpFrom, smtpHost: d.integrations.smtpHost, smtpPort: d.integrations.smtpPort, smtpUser: d.integrations.smtpUser, smtpPass: "" });
    setTrack({ gaTrackingId: d.integrations.gaTrackingId, fbPixelId: d.integrations.fbPixelId });
  });
  useEffect(() => { load().catch((e) => toast(e.message, "error")); }, [toast]);

  useEffect(() => {
    const els = SECTIONS.map((x) => document.getElementById(x.id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver((entries) => {
      const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (top) setActive(top.target.id);
    }, { rootMargin: "-20% 0px -60% 0px" });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [s]);

  async function patch(key: string, body: Record<string, unknown>, message: string) {
    setBusy(key);
    try { await api("/api/admin/settings", { method: "PATCH", json: body }); toast(message); await load(); }
    catch (e) { toast((e as Error).message, "error"); }
    setBusy(null);
  }

  async function changePassword() {
    if (pw.next !== pw.again) return toast("The new passwords don't match.", "error");
    if (pw.next.length < 10) return toast("Use at least 10 characters.", "error");
    setBusy("pw");
    try {
      await api("/api/admin/settings/password", { method: "PUT", json: { currentPassword: pw.current, newPassword: pw.next } });
      toast("Password changed");
      setPw({ current: "", next: "", again: "" });
      await load();
    } catch (e) { toast((e as Error).message, "error"); }
    setBusy(null);
  }

  async function testEmail() {
    setBusy("test");
    try { const r = await api<{ sentTo: string }>("/api/admin/settings/test-email", { method: "POST" }); toast(`Test email sent to ${r.sentTo}. Check your inbox.`); }
    catch (e) { toast((e as Error).message, "error"); }
    setBusy(null);
  }

  if (!s) return <Spinner />;
  const ps = strength(pw.next);
  const rate = Number(pricing.usdRate.replace(/,/g, "")) || liveRate;
  const connected = (ok: boolean, yes: string, no: string) => ok ? <Status tone="green" icon="check_circle">{yes}</Status> : <Status tone="amber" icon="warning">{no}</Status>;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Settings" description="Your account, prices, payments and the services the shop uses." />

      {s.usingStarterPassword && (
        <Notice tone="red" icon="lock_open" title="Your account still uses the starter password" action={<a href="#password" className={btnPrimary}>Change password</a>}>
          It&apos;s the password the shop was set up with, and it&apos;s easy to guess. Anyone who guesses it can see orders and customer details.
        </Notice>
      )}

      <div className="flex flex-wrap gap-6 items-start">
        <nav aria-label="Settings sections" className="hidden lg:flex flex-col gap-0.5 w-[210px] sticky top-6">
          {SECTIONS.map((x) => (
            <a key={x.id} href={`#${x.id}`} aria-current={active === x.id ? "true" : undefined} className={`flex items-center gap-2.5 h-[38px] px-3 rounded-[10px] text-sm ${active === x.id ? "bg-tint text-primary font-semibold" : "text-[#3d3a55] font-medium hover:bg-tint-2"}`}>
              <Icon name={x.icon} className="!text-[20px]" />{x.label}
            </a>
          ))}
        </nav>

        <div className="flex-[999_1_520px] min-w-0 flex flex-col gap-5">
          <Section id="profile" title="Your profile">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Field label="Name"><input className={input} value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} /></Field>
              <Field label="Email you sign in with" help="Use an inbox you check, so password resets and test emails reach you.">
                <input className={input} type="email" value={profile.email} onChange={(e) => setProfile({ ...profile, email: e.target.value })} />
              </Field>
            </div>
            <div><button type="button" className={btnPrimary} disabled={busy === "profile"} onClick={() => patch("profile", { profile }, "Profile saved")}>Save profile</button></div>
          </Section>

          <Section id="password" title="Password">
            <Field label="Current password" className="max-w-[360px]"><input className={input} type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></Field>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Field label="New password" help={ps ? <span className={ps.ok ? "text-[#157347] font-semibold" : "text-secondary font-semibold"}>{ps.text}</span> : "At least 10 characters."}>
                <input className={input} type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
              </Field>
              <Field label="Type it again" help={pw.again && pw.again !== pw.next ? <span className="text-secondary font-semibold">Doesn&apos;t match</span> : undefined}>
                <input className={input} type="password" autoComplete="new-password" value={pw.again} onChange={(e) => setPw({ ...pw, again: e.target.value })} />
              </Field>
            </div>
            <p className="text-[12.5px] text-ink-muted">Tip: a short phrase of 3–4 words is easy to remember and hard to guess.</p>
            <div><button type="button" className={btnPrimary} disabled={busy === "pw" || !pw.current || !pw.next || pw.next !== pw.again} onClick={changePassword}>Change password</button></div>
          </Section>

          <Section id="pricing" title="Prices and delivery" help="You set prices in naira. Visitors who switch to dollars see them converted with this rate.">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-start">
              <Field label="Naira per US dollar" help={`Example: a ₦3,500 book shows as $${(3500 / (rate || 1)).toFixed(2)}.`}>
                <input className={input} inputMode="numeric" value={pricing.usdRate} onChange={(e) => setPricing({ ...pricing, usdRate: e.target.value })} />
              </Field>
              <p className="p-3.5 bg-page rounded-xl text-[13.5px] leading-relaxed text-[#3d3a55]">Books with their own dollar price keep it. Everything else follows this rate.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Field label="Delivery fee for printed copies (₦)" help="Added once per order that includes a printed copy.">
                <input className={input} inputMode="numeric" value={pricing.deliveryFee} onChange={(e) => setPricing({ ...pricing, deliveryFee: e.target.value })} />
              </Field>
              <Field label="Free delivery on printed orders from (₦)" optional help={Number(pricing.freeDeliveryFrom) > 0 ? `Orders with ${naira(Number(pricing.freeDeliveryFrom))} or more of printed books ship free.` : "Leave empty for no free delivery."}>
                <input className={input} inputMode="numeric" value={pricing.freeDeliveryFrom} onChange={(e) => setPricing({ ...pricing, freeDeliveryFrom: e.target.value })} />
              </Field>
            </div>
            <div><button type="button" className={btnPrimary} disabled={busy === "pricing"} onClick={() => patch("pricing", { pricing: { usdRate: pricing.usdRate, deliveryFee: pricing.deliveryFee || "0", freeDeliveryFrom: pricing.freeDeliveryFrom || "0" } }, "Prices saved. The shop uses them straight away.")}>Save prices</button></div>
          </Section>

          <Section id="payments" title="Payments" help="Customers pay by card, bank transfer or USSD through Paystack."
            badge={connected(s.integrations.paystackSecretKeySet, `Connected${s.integrations.paystackMode ? ` · ${s.integrations.paystackMode === "live" ? "live payments" : "test mode"}` : ""}`, "Not connected")}>
            {s.integrations.paystackMode === "test" && <p className="px-3.5 py-3 bg-[#fff3df] rounded-[10px] text-[13.5px] text-[#6b3f00]">You&apos;re using test keys, so no real money is collected. Switch to your live keys before launch.</p>}
            {!replacingKeys && s.integrations.paystackSecretKeySet ? (
              <>
                <dl className="grid grid-cols-[auto_1fr] gap-x-[18px] gap-y-2.5 text-sm">
                  <dt className="text-ink-muted">Public key</dt><dd className="font-mono text-[13.5px] break-all">{s.integrations.paystackPublicKey ? `${s.integrations.paystackPublicKey.slice(0, 8)}••••••••${s.integrations.paystackPublicKey.slice(-4)}` : "—"}</dd>
                  <dt className="text-ink-muted">Secret key</dt><dd className="font-mono text-[13.5px]">Saved · hidden for safety</dd>
                </dl>
                <div className="flex flex-wrap gap-2.5"><button type="button" className={btnSecondary} onClick={() => setReplacingKeys(true)}>Replace keys</button><a href="https://dashboard.paystack.com" target="_blank" rel="noopener" className={btnSecondary}><Icon name="open_in_new" />Open Paystack</a></div>
              </>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <Field label="Public key" help="Starts with pk_live_ or pk_test_."><input className={`${input} font-mono`} value={pay.paystackPublicKey} onChange={(e) => setPay({ ...pay, paystackPublicKey: e.target.value })} /></Field>
                  <Field label="Secret key" help="Starts with sk_live_ or sk_test_. Find both under Settings → API keys in Paystack."><input className={`${input} font-mono`} type="password" autoComplete="off" value={pay.paystackSecretKey} onChange={(e) => setPay({ ...pay, paystackSecretKey: e.target.value })} /></Field>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <button type="button" className={btnPrimary} disabled={busy === "pay"} onClick={async () => { await patch("pay", { integrations: pay }, "Paystack keys saved"); setReplacingKeys(false); }}>Save keys</button>
                  {s.integrations.paystackSecretKeySet && <button type="button" className={btnSecondary} onClick={() => setReplacingKeys(false)}>Cancel</button>}
                </div>
              </>
            )}
          </Section>

          <Section id="email" title="Emails to customers" help="Order receipts, download links, shipping updates, replies to messages and password resets go out through this mail server."
            badge={connected(!!(s.integrations.smtpHost && s.integrations.smtpUser && s.integrations.smtpPassSet), "Set up", "Not set up — emails won't send")}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Field label="Send emails from" help="e.g. Kairos Bookshop <info@kairosbookshop.org>"><input className={input} value={mail.smtpFrom} onChange={(e) => setMail({ ...mail, smtpFrom: e.target.value })} /></Field>
              <Field label="Mail server"><input className={input} value={mail.smtpHost} onChange={(e) => setMail({ ...mail, smtpHost: e.target.value })} placeholder="e.g. smtp.your-provider.com" /></Field>
              <Field label="Port" help="Usually 465 or 587."><input className={input} inputMode="numeric" value={mail.smtpPort} onChange={(e) => setMail({ ...mail, smtpPort: e.target.value })} /></Field>
              <Field label="Username"><input className={input} value={mail.smtpUser} onChange={(e) => setMail({ ...mail, smtpUser: e.target.value })} /></Field>
            </div>
            <Field label="Password" className="max-w-[360px]" help={s.integrations.smtpPassSet ? "Saved. Type a new one only to change it." : undefined}>
              <input className={input} type="password" autoComplete="off" value={mail.smtpPass} onChange={(e) => setMail({ ...mail, smtpPass: e.target.value })} placeholder={s.integrations.smtpPassSet ? "••••••••" : ""} />
            </Field>
            <div className="flex flex-wrap gap-2.5">
              <button type="button" className={btnPrimary} disabled={busy === "mail"} onClick={() => patch("mail", { integrations: mail }, "Email settings saved")}>Save</button>
              <button type="button" className={btnSecondary} disabled={busy === "test"} onClick={testEmail}><Icon name="send" />{busy === "test" ? "Sending…" : "Send me a test email"}</button>
            </div>
          </Section>

          <Section id="analytics" title="Visitor tracking" help="Optional. Paste the IDs from Google Analytics and Facebook to see where visitors come from.">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Field label="Google Analytics ID"><input className={input} value={track.gaTrackingId} onChange={(e) => setTrack({ ...track, gaTrackingId: e.target.value })} placeholder="G-XXXXXXXXXX" /></Field>
              <Field label="Facebook Pixel ID"><input className={input} value={track.fbPixelId} onChange={(e) => setTrack({ ...track, fbPixelId: e.target.value })} placeholder="15–16 digit number" /></Field>
            </div>
            <div><button type="button" className={btnPrimary} disabled={busy === "track"} onClick={() => patch("track", { integrations: track }, "Saved")}>Save</button></div>
          </Section>
        </div>
      </div>
    </div>
  );
}
