"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import AccountShell, { Panel } from "@/components/account/AccountShell";

interface Profile { name: string; email: string; phone: string; hasPassword: boolean; providers: string[] }

const inputCls = "w-full h-12 px-3.5 rounded-xl border border-line bg-white text-[15px] text-ink placeholder:text-[#8a86a3] outline-none focus:border-primary focus:ring-[3px] focus:ring-tint transition-shadow disabled:bg-page disabled:text-ink-muted";

function Field({ label, id, hint, children }: { label: string; id: string; hint?: string; children: React.ReactNode }) {
  return <div><label htmlFor={id} className="block mb-1.5 text-sm font-semibold">{label}</label>{children}{hint && <p className="mt-1.5 text-[13px] text-ink-muted">{hint}</p>}</div>;
}

function Note({ tone, children }: { tone: "error" | "success"; children: React.ReactNode }) {
  return <p role={tone === "error" ? "alert" : "status"} className={`rounded-xl px-3.5 py-3 text-sm ${tone === "error" ? "bg-blush text-secondary" : "bg-tint text-primary"}`}>{children}</p>;
}

export default function ProfilePage() {
  const { status, update } = useSession();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  useEffect(() => {
    if (status !== "authenticated") return;
    fetch("/api/account/profile").then((r) => r.json()).then((p: Profile) => {
      setProfile(p);
      const parts = (p.name || "").trim().split(/\s+/);
      setFirst(parts[0] || "");
      setLast(parts.slice(1).join(" "));
      setPhone(p.phone || "");
    }).catch(() => {});
  }, [status]);

  async function saveDetails(e: React.FormEvent) {
    e.preventDefault();
    const name = `${first} ${last}`.trim();
    if (!name) { setMsg({ tone: "error", text: "Add your name." }); return; }
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/account/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, phone: phone.trim() }) });
      if (!res.ok) throw new Error();
      await update?.({ name });
      setMsg({ tone: "success", text: "Your details are saved." });
    } catch { setMsg({ tone: "error", text: "We couldn't save your details. Please try again." }); }
    finally { setSaving(false); }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwMsg(null);
    if (next.length < 8) return setPwMsg({ tone: "error", text: "Your new password needs at least 8 characters." });
    if (next !== confirmPw) return setPwMsg({ tone: "error", text: "The new passwords don't match." });
    setPwSaving(true);
    try {
      const res = await fetch("/api/account/password", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ currentPassword: current, newPassword: next }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { setPwMsg({ tone: "error", text: d.error || "We couldn't update your password." }); return; }
      setCurrent(""); setNext(""); setConfirmPw("");
      setPwMsg({ tone: "success", text: "Your password is updated." });
    } finally { setPwSaving(false); }
  }

  const google = profile?.providers.includes("google");

  return (
    <AccountShell title="Profile" sub="Your details and password.">
      {!profile ? <div className="h-96 rounded-[20px] bg-tint-2 animate-pulse" /> : (
        <div className="flex flex-col gap-4 max-w-[760px]">
          <Panel>
            <form onSubmit={saveDetails} className="flex flex-col gap-4">
              <h2 className="font-display font-bold text-xl">Personal details</h2>
              <div className="grid sm:grid-cols-2 gap-4">
                <Field label="First name" id="first"><input id="first" autoComplete="given-name" value={first} onChange={(e) => setFirst(e.target.value)} className={inputCls} /></Field>
                <Field label="Last name" id="last"><input id="last" autoComplete="family-name" value={last} onChange={(e) => setLast(e.target.value)} className={inputCls} /></Field>
              </div>
              <Field label="Email address" id="email" hint="This is the email you sign in with. Contact us if you need to change it."><input id="email" type="email" value={profile.email} disabled className={inputCls} /></Field>
              <Field label="Phone number" id="phone"><input id="phone" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+234 800 000 0000" className={inputCls} /></Field>
              {msg && <Note tone={msg.tone}>{msg.text}</Note>}
              <div><button type="submit" disabled={saving} className="h-12 px-5 rounded-xl bg-primary text-white font-semibold hover:bg-[#25168a] disabled:opacity-60">{saving ? "Saving…" : "Save changes"}</button></div>
            </form>
          </Panel>

          {profile.hasPassword && (
            <Panel>
              <form onSubmit={changePassword} className="flex flex-col gap-4">
                <h2 className="font-display font-bold text-xl">Change password</h2>
                <Field label="Current password" id="current"><input id="current" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} placeholder="Enter your current password" className={inputCls} required /></Field>
                <div className="grid sm:grid-cols-2 gap-4">
                  <Field label="New password" id="new" hint="At least 8 characters."><input id="new" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} className={inputCls} required /></Field>
                  <Field label="Confirm new password" id="confirm"><input id="confirm" type="password" autoComplete="new-password" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} className={inputCls} required /></Field>
                </div>
                {pwMsg && <Note tone={pwMsg.tone}>{pwMsg.text}</Note>}
                <div><button type="submit" disabled={pwSaving} className="h-12 px-5 rounded-xl border border-line bg-white font-semibold hover:border-primary disabled:opacity-60">{pwSaving ? "Updating…" : "Update password"}</button></div>
              </form>
            </Panel>
          )}

          {google && (
            <Panel className="!p-[22px] flex items-center gap-3.5">
              <span className="w-11 h-11 rounded-xl bg-tint text-primary grid place-items-center shrink-0"><span className="material-symbols-outlined text-[22px]">link</span></span>
              <div><b className="block text-[15.5px]">Signed in with Google</b><span className="text-sm text-ink-muted">You can sign in with your Google account{profile.hasPassword ? " or your password" : ""}.</span></div>
            </Panel>
          )}
        </div>
      )}
    </AccountShell>
  );
}
