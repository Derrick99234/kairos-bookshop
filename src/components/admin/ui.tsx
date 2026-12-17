"use client";

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";

/* ---------- Class names shared across admin screens ---------- */

export const btn = "inline-flex items-center justify-center gap-2 h-[42px] px-4 rounded-[10px] text-sm font-semibold whitespace-nowrap transition-colors disabled:opacity-50 disabled:cursor-not-allowed";
export const btnPrimary = `${btn} bg-primary text-white border border-primary hover:bg-[#25168a]`;
export const btnSecondary = `${btn} bg-white text-ink border border-[#d9d5ea] hover:bg-tint-2`;
export const btnDanger = `${btn} bg-white text-secondary border border-[#f3c4c0] hover:bg-blush`;
export const btnSm = "!h-9 !px-3 !text-[13.5px]";
export const input = "w-full h-[42px] px-3 rounded-[10px] border border-[#d9d5ea] bg-white text-sm text-ink placeholder:text-[#8a86a3] focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15";
export const textarea = "w-full px-3 py-2.5 rounded-[10px] border border-[#d9d5ea] bg-white text-sm text-ink leading-relaxed placeholder:text-[#8a86a3] focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 resize-y";
export const card = "bg-white border border-line rounded-2xl";

export const TONE = { green: "text-[#157347]", amber: "text-[#9a5b00]", red: "text-secondary", muted: "text-ink-muted", indigo: "text-primary" } as const;
export type Tone = keyof typeof TONE;

/* ---------- Formatting ---------- */

export const naira = (n: number) => `₦${Math.round(n).toLocaleString("en-NG")}`;

export function shortDate(d: string | Date) {
  const date = new Date(d);
  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const t = date.getTime();
  const time = date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  if (t >= startOfToday) return `Today, ${time}`;
  if (t >= startOfToday - 86400000) return "Yesterday";
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(date.getFullYear() !== today.getFullYear() && { year: "numeric" }) });
}

export function ago(d: string | Date) {
  const days = Math.floor((Date.now() - new Date(d).getTime()) / 86400000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  return `${days} days ago`;
}

export const initials = (name: string) =>
  name.replace(/^(pastor|dr|prophet|rev)\.?\s+/i, "").split(/\s+/).filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "?";

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/* ---------- Layout pieces ---------- */

export function Icon({ name, className = "", fill = false }: { name: string; className?: string; fill?: boolean }) {
  return (
    <span aria-hidden="true" className={`material-symbols-outlined ${className}`} style={fill ? { fontVariationSettings: "'FILL' 1" } : undefined}>
      {name}
    </span>
  );
}

export function PageHeader({ title, description, actions, crumbs }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; crumbs?: { label: string; href?: string }[] }) {
  return (
    <div className="flex flex-col gap-4">
      {crumbs && (
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-[13.5px] text-ink-muted">
          {crumbs.map((c, i) => (
            <span key={c.label} className="flex items-center gap-2">
              {i > 0 && <span aria-hidden="true">/</span>}
              {c.href ? <a href={c.href} className="font-semibold text-primary hover:underline">{c.label}</a> : <span>{c.label}</span>}
            </span>
          ))}
        </nav>
      )}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-[680px] min-w-0">
          <h1 className="font-display font-bold text-[26px] lg:text-[32px] leading-tight tracking-[-0.02em] text-ink">{title}</h1>
          {description && <p className="mt-1.5 text-[15px] text-ink-muted leading-relaxed">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
      </header>
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange, label }: { tabs: { id: T; label: string; count?: number; urgent?: boolean }[]; value: T; onChange: (id: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="flex gap-1 border-b border-line overflow-x-auto no-scrollbar">
      {tabs.map((t) => {
        const on = t.id === value;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(t.id)}
            className={`shrink-0 inline-flex items-center gap-2 h-11 px-3.5 -mb-px border-b-2 text-sm font-semibold transition-colors ${on ? "border-primary text-primary" : "border-transparent text-ink-muted hover:text-ink"}`}
          >
            {t.label}
            {t.count !== undefined && <span className={`text-[12.5px] ${t.urgent && t.count > 0 ? "text-secondary" : on ? "text-primary" : "text-[#6e6a88]"}`}>{t.count.toLocaleString()}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function Status({ tone, icon, children, className = "" }: { tone: Tone; icon?: string; children: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-[13.5px] font-semibold ${TONE[tone]} ${className}`}>
      {icon && <Icon name={icon} fill className="!text-[17px]" />}
      {children}
    </span>
  );
}

export function Notice({ tone = "indigo", icon, title, children, action }: { tone?: "red" | "amber" | "indigo" | "green"; icon: string; title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  const tile = { red: "bg-blush text-secondary", amber: "bg-[#fff3df] text-[#9a5b00]", indigo: "bg-tint text-primary", green: "bg-[#e6f4ec] text-[#157347]" }[tone];
  const border = tone === "red" ? "border-[#f3c4c0]" : "border-line";
  return (
    <div role={tone === "red" ? "alert" : undefined} className={`flex flex-wrap items-center gap-3.5 p-4 bg-white border ${border} rounded-[14px]`}>
      <span className={`w-10 h-10 rounded-xl grid place-items-center shrink-0 ${tile}`}><Icon name={icon} /></span>
      <div className="flex-[1_1_320px] min-w-0">
        <p className="text-[15px] font-semibold text-ink">{title}</p>
        {children && <p className="mt-0.5 text-[13.5px] text-ink-muted leading-relaxed">{children}</p>}
      </div>
      {action}
    </div>
  );
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative w-11 h-[26px] rounded-full shrink-0 transition-colors disabled:opacity-50 ${checked ? "bg-primary" : "bg-[#d9d5ea]"}`}
    >
      <span className={`absolute top-[3px] w-5 h-5 rounded-full bg-white shadow transition-[left] ${checked ? "left-[21px]" : "left-[3px]"}`} />
    </button>
  );
}

export function Field({ label, help, optional, children, className = "" }: { label: string; help?: ReactNode; optional?: boolean; children: ReactNode; className?: string }) {
  return (
    <label className={`flex flex-col gap-1.5 text-[13.5px] font-semibold text-ink ${className}`}>
      <span>{label}{optional && <span className="ml-1.5 font-normal text-ink-muted">optional</span>}</span>
      {children}
      {help && <span className="text-[12.5px] font-normal text-ink-muted leading-snug">{help}</span>}
    </label>
  );
}

export function SearchBox({ value, onChange, placeholder, className = "" }: { value: string; onChange: (v: string) => void; placeholder: string; className?: string }) {
  return (
    <label className={`relative ${className}`}>
      <span className="sr-only">{placeholder}</span>
      <Icon name="search" className="absolute left-3 top-[11px] text-[#6e6a88] !text-[20px]" />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={`${input} pl-10`} />
    </label>
  );
}

export function Pager({ page, pages, total, shown, noun, onPage }: { page: number; pages: number; total: number; shown: number; noun: string; onPage: (p: number) => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-[13.5px] text-ink-muted">
      <span>{total === 0 ? `No ${noun}` : `Showing ${shown.toLocaleString()} of ${plural(total, noun.replace(/s$/, ""), noun)}`}</span>
      {pages > 1 && (
        <span className="flex items-center gap-2">
          <button type="button" className={`${btnSecondary} ${btnSm}`} disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
          <span>Page {page} of {pages}</span>
          <button type="button" className={`${btnSecondary} ${btnSm}`} disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button>
        </span>
      )}
    </div>
  );
}

export function Empty({ icon, title, children }: { icon: string; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center text-center gap-2 px-6 py-14">
      <span className="w-12 h-12 rounded-2xl bg-tint text-primary grid place-items-center"><Icon name={icon} /></span>
      <p className="text-[15px] font-semibold text-ink">{title}</p>
      {children && <p className="text-[13.5px] text-ink-muted max-w-[44ch]">{children}</p>}
    </div>
  );
}

export function Cover({ src, className = "w-10 h-14" }: { src?: string | null; className?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className={`${className} object-cover rounded-[3px] shadow-[0_2px_6px_rgba(26,24,48,0.18)] shrink-0 bg-tint-2`} />
  ) : (
    <span aria-hidden="true" className={`${className} rounded-[3px] bg-tint text-primary grid place-items-center shrink-0`}><Icon name="menu_book" className="!text-[18px]" /></span>
  );
}

export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2.5 py-16 text-sm text-ink-muted">
      <span className="w-5 h-5 rounded-full border-2 border-tint border-t-primary animate-spin" />
      {label}…
    </div>
  );
}

/* ---------- Uploads ---------- */

export type UploadKind = "cover" | "pdf" | "blog" | "audio";

/** Uploads a file to the server through /api/upload and returns the address to save. */
export async function uploadFile(file: File, type: UploadKind): Promise<string> {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("type", type);
  const res = await fetch("/api/upload", { method: "POST", body: fd });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.url) throw new Error(data.error || "Upload failed. Check your connection and try again.");
  return data.url as string;
}

/** A hidden file input plus a function that opens it; calls onFile with the picked file. */
export function useFilePicker(accept: string, onFile: (f: File) => void) {
  const ref = useRef<HTMLInputElement>(null);
  const inputEl = (
    <input
      ref={ref}
      type="file"
      accept={accept}
      className="hidden"
      onChange={(e) => {
        const f = e.target.files?.[0];
        if (f) onFile(f);
        e.target.value = "";
      }}
    />
  );
  return { open: () => ref.current?.click(), inputEl };
}

/* ---------- Toasts ---------- */

type ToastMsg = { id: number; text: string; tone: "ok" | "error" };
const ToastCtx = createContext<(text: string, tone?: "ok" | "error") => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastMsg[]>([]);
  const push = useCallback((text: string, tone: "ok" | "error" = "ok") => {
    const id = Date.now() + Math.random();
    setItems((xs) => [...xs, { id, text, tone }]);
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), tone === "error" ? 7000 : 4000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div aria-live="polite" className="fixed z-[200] bottom-24 lg:bottom-6 left-1/2 -translate-x-1/2 flex flex-col gap-2 w-[min(92vw,440px)] pointer-events-none">
        {items.map((t) => (
          <div key={t.id} className={`pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-xl shadow-[0_12px_32px_-12px_rgba(26,24,48,0.45)] text-sm font-medium ${t.tone === "error" ? "bg-secondary text-white" : "bg-ink text-white"}`}>
            <Icon name={t.tone === "error" ? "error" : "check_circle"} fill className="!text-[19px] shrink-0" />
            <span className="leading-snug">{t.text}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);

/** fetch wrapper for admin JSON APIs: throws the API's error message. */
export async function api<T = unknown>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const res = await fetch(url, {
    ...rest,
    ...(json !== undefined && { body: JSON.stringify(json), headers: { "Content-Type": "application/json", ...rest.headers } }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || "Something went wrong. Try again.");
  return data as T;
}
