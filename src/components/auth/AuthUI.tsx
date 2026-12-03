"use client";

import Link from "next/link";
import { useState } from "react";
import { signIn } from "next-auth/react";
import { Wordmark } from "@/components/Header";

/** Pages that render without the site header/footer. */
export const AUTH_ROUTES = ["/signin", "/signup", "/forgot-password", "/reset-password"];

/** Only allow same-site relative paths as post-auth destinations. */
export function safeCallback(raw: string | null): string {
  return raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : "/";
}

const QUOTES = {
  signin: { text: "Getting Results in Prayer changed how I pray every morning. I stopped rushing and started seeing answers.", name: "Samuel O.", place: "Lagos, Nigeria", book: "Getting Results in Prayer" },
  signup: { text: "The Realm of Faith has real depth of revelation. It's my daily companion now.", name: "Anabelle A.", place: "London, UK", book: "The Realm of Faith" },
};

function MobileTopBar() {
  return (
    <div className="lg:hidden flex items-center justify-between h-[60px]">
      <Link href="/" aria-label="Kairos Bookshop home"><Wordmark size="sm" /></Link>
      <Link href="/" aria-label="Close" className="-mr-2.5 w-11 h-11 grid place-items-center text-ink rounded-full hover:bg-tint-2">
        <span className="material-symbols-outlined">close</span>
      </Link>
    </div>
  );
}

function DesktopTopBar() {
  return (
    <div className="hidden lg:flex items-center justify-between">
      <Link href="/" aria-label="Kairos Bookshop home"><Wordmark /></Link>
      <Link href="/books" className="text-[14.5px] font-semibold text-ink-muted hover:text-ink transition-colors">Back to shop</Link>
    </div>
  );
}

const COPYRIGHT = <>&copy; {new Date().getFullYear()} Kairos Bookshop · Gospel Pillars International</>;

/** Sign in / sign up: form on the left, reader testimonial on the right (desktop). */
export function AuthSplit({ quote, children }: { quote: keyof typeof QUOTES; children: React.ReactNode }) {
  const q = QUOTES[quote];
  return (
    <div className="min-h-screen bg-white text-ink grid lg:grid-cols-2 lg:gap-6 lg:p-6">
      <main className="flex flex-col px-5 pb-8 lg:px-10 lg:py-4">
        <MobileTopBar />
        <DesktopTopBar />
        <div className="flex-1 flex lg:items-center justify-center pt-6 lg:py-10">
          <div className="w-full max-w-[420px] flex flex-col gap-5">{children}</div>
        </div>
      </main>
      <aside className="hidden lg:flex relative overflow-hidden rounded-[28px] bg-ink-deep text-white p-16 flex-col justify-end">
        <div aria-hidden="true" className="absolute inset-0 pointer-events-none" style={{ background: "radial-gradient(560px 420px at 100% 0%, rgba(219,50,51,0.32), transparent 60%), radial-gradient(480px 400px at 0% 100%, rgba(140,128,255,0.3), transparent 60%)" }} />
        <figure className="relative m-0 flex flex-col gap-7">
          <span aria-hidden="true" className="font-display text-[120px] leading-[0.6] h-14 text-rose">&ldquo;</span>
          <blockquote className="m-0 font-display text-[34px] leading-[1.22] font-semibold tracking-[-0.015em] max-w-[20ch]">{q.text}</blockquote>
          <figcaption className="pt-6 border-t border-white/20 flex justify-between items-end gap-4">
            <div><b className="block text-base">{q.name}</b><span className="text-sm text-lilac">{q.place}</span></div>
            <span className="text-sm text-lilac text-right">Read <span className="text-white font-semibold">{q.book}</span></span>
          </figcaption>
        </figure>
      </aside>
    </div>
  );
}

/** Recovery screens: a single centred card. */
export function AuthCard({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-white lg:bg-page text-ink flex flex-col px-5 pb-8 lg:px-16 lg:py-10">
      <MobileTopBar />
      <DesktopTopBar />
      <div className="flex-1 flex lg:items-center justify-center pt-6 lg:py-10">
        <div className="w-full max-w-[440px] flex flex-col gap-5 lg:bg-white lg:border lg:border-line lg:rounded-3xl lg:px-10 lg:py-11">{children}</div>
      </div>
      <p className="hidden lg:block text-center text-[13px] text-[#8a86a3]">{COPYRIGHT}</p>
    </div>
  );
}

export function AuthHeading({ title, sub, icon, tone = "indigo" }: { title: string; sub: React.ReactNode; icon?: string; tone?: "indigo" | "red" }) {
  return (
    <>
      {icon && (
        <span className={`w-14 h-14 rounded-2xl grid place-items-center ${tone === "red" ? "bg-blush text-secondary" : "bg-tint text-primary"}`}>
          <span className="material-symbols-outlined text-[28px]">{icon}</span>
        </span>
      )}
      <div>
        <h1 className="font-display font-extrabold text-[30px] lg:text-[36px] leading-[1.1] tracking-[-0.02em]">{title}</h1>
        <p className="mt-2.5 text-[15px] lg:text-base text-ink-muted">{sub}</p>
      </div>
    </>
  );
}

const inputCls = "w-full h-12 px-3.5 rounded-xl border border-line bg-white text-[15px] text-ink placeholder:text-[#8a86a3] outline-none focus:border-primary focus:ring-[3px] focus:ring-tint transition-shadow";

type FieldProps = React.InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; aside?: React.ReactNode; name: string };

export function Field({ label, hint, aside, name, ...rest }: FieldProps) {
  return (
    <div>
      <div className="flex justify-between items-baseline mb-1.5">
        <label htmlFor={name} className="text-sm font-semibold text-ink">{label}</label>
        {aside}
      </div>
      <input id={name} name={name} className={inputCls} {...rest} />
      {hint && <p className="mt-1.5 text-[13px] text-ink-muted">{hint}</p>}
    </div>
  );
}

export function PasswordField({ label, hint, aside, name, ...rest }: FieldProps) {
  const [show, setShow] = useState(false);
  return (
    <div>
      <div className="flex justify-between items-baseline mb-1.5">
        <label htmlFor={name} className="text-sm font-semibold text-ink">{label}</label>
        {aside}
      </div>
      <div className="relative">
        <input id={name} name={name} type={show ? "text" : "password"} className={`${inputCls} pr-12`} {...rest} />
        <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show} className="absolute right-1 top-1 w-10 h-10 grid place-items-center text-ink-muted hover:text-ink rounded-lg">
          <span className="material-symbols-outlined text-[20px]">{show ? "visibility_off" : "visibility"}</span>
        </button>
      </div>
      {hint && <p className="mt-1.5 text-[13px] text-ink-muted">{hint}</p>}
    </div>
  );
}

export function SubmitButton({ loading, children, loadingText }: { loading?: boolean; children: React.ReactNode; loadingText: string }) {
  return (
    <button type="submit" disabled={loading} className="w-full h-[50px] rounded-xl bg-primary text-white text-[15.5px] font-semibold hover:bg-[#25168a] active:scale-[0.99] transition disabled:opacity-60 disabled:cursor-not-allowed">
      {loading ? loadingText : children}
    </button>
  );
}

export function PrimaryLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="w-full h-[50px] rounded-xl bg-primary text-white text-[15.5px] font-semibold hover:bg-[#25168a] transition-colors flex items-center justify-center">
      {children}
    </Link>
  );
}

export function GoogleButton({ callbackUrl }: { callbackUrl: string }) {
  return (
    <button type="button" onClick={() => signIn("google", { redirectTo: callbackUrl })} className="w-full h-[50px] rounded-xl border border-line bg-white text-ink text-[15px] font-semibold flex items-center justify-center gap-2.5 hover:bg-tint-2 transition-colors">
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" />
        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
      </svg>
      Continue with Google
    </button>
  );
}

export function OrDivider() {
  return (
    <div className="flex items-center gap-3.5 text-[13px] text-[#8a86a3]">
      <span className="flex-1 h-px bg-line" />or with email<span className="flex-1 h-px bg-line" />
    </div>
  );
}

export function Alert({ tone, children }: { tone: "error" | "success"; children: React.ReactNode }) {
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`flex gap-2.5 items-start rounded-xl px-3.5 py-3 text-sm ${tone === "error" ? "bg-blush text-secondary" : "bg-tint text-primary"}`}>
      <span className="material-symbols-outlined text-[20px]">{tone === "error" ? "error" : "check_circle"}</span>
      <span className="pt-px">{children}</span>
    </div>
  );
}

export function BackToSignIn() {
  return (
    <Link href="/signin" className="self-start inline-flex items-center gap-1.5 text-[14.5px] font-semibold text-primary hover:text-[#25168a]">
      <span className="material-symbols-outlined text-[20px]">arrow_back</span>Back to sign in
    </Link>
  );
}

export function SwitchLine({ text, href, label }: { text: string; href: string; label: string }) {
  return (
    <p className="text-center text-[14.5px] text-ink-muted">
      {text} <Link href={href} className="font-semibold text-primary hover:text-[#25168a]">{label}</Link>
    </p>
  );
}
