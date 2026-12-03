"use client";

import Link from "next/link";
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useSession, signOut } from "next-auth/react";

const NAV = [
  { href: "/account", icon: "dashboard", label: "Overview" },
  { href: "/account/orders", icon: "receipt_long", label: "Orders" },
  { href: "/account/wishlist", icon: "favorite", label: "Saved books" },
  { href: "/account/addresses", icon: "location_on", label: "Addresses" },
  { href: "/account/profile", icon: "person", label: "Profile" },
];

export function initials(name?: string | null, email?: string | null) {
  const src = (name || email || "?").trim();
  const parts = src.split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

/** Account page frame: sign-in guard, desktop side menu, mobile tabs and the page heading. */
export default function AccountShell({ title, sub, children, back }: {
  title: React.ReactNode; sub?: React.ReactNode; children: React.ReactNode; back?: { href: string; label: string };
}) {
  const { data: session, status } = useSession();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (status === "unauthenticated") router.push(`/signin?callbackUrl=${encodeURIComponent(pathname)}`);
  }, [status, router, pathname]);

  const isActive = (href: string) => (href === "/account" ? pathname === "/account" : pathname.startsWith(href));
  const user = session?.user;

  if (status !== "authenticated") {
    return (
      <main className="bg-page min-h-[70vh]">
        <div className="max-w-[1240px] mx-auto px-4 lg:px-8 pt-8 lg:pt-10 pb-24 lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-12 animate-pulse">
          <div className="hidden lg:flex flex-col gap-2">{NAV.map((n) => <div key={n.href} className="h-11 rounded-xl bg-tint-2" />)}</div>
          <div className="flex flex-col gap-4"><div className="h-10 w-64 rounded bg-tint-2" /><div className="h-64 rounded-[20px] bg-tint-2" /></div>
        </div>
      </main>
    );
  }

  return (
    <main className="bg-page text-ink">
      <div className="max-w-[1240px] mx-auto px-4 lg:px-8 pt-5 lg:pt-10 pb-14 lg:pb-24 lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-12 lg:items-start">
        {/* Desktop side menu */}
        <aside className="hidden lg:flex flex-col gap-[18px] sticky top-24">
          <div className="flex items-center gap-3 px-1.5">
            <span className="w-[46px] h-[46px] rounded-full bg-ink-deep text-white grid place-items-center font-bold shrink-0">{initials(user?.name, user?.email)}</span>
            <div className="min-w-0"><b className="block text-[15.5px] truncate">{user?.name || "My account"}</b><span className="block text-[13px] text-ink-muted truncate">{user?.email}</span></div>
          </div>
          <nav aria-label="Account" className="flex flex-col gap-0.5">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} aria-current={isActive(n.href) ? "page" : undefined}
                className={`flex items-center gap-3 px-3.5 py-[11px] rounded-xl text-[15px] transition-colors ${isActive(n.href) ? "bg-tint text-primary font-semibold" : "text-ink font-medium hover:bg-tint-2"}`}>
                <span className="material-symbols-outlined text-[21px]">{n.icon}</span>{n.label}
              </Link>
            ))}
          </nav>
          <div className="h-px bg-line" />
          <button type="button" onClick={() => signOut({ callbackUrl: "/" })} className="flex items-center gap-3 px-3.5 py-[11px] rounded-xl text-[15px] font-medium text-secondary hover:bg-blush text-left">
            <span className="material-symbols-outlined text-[21px]">logout</span>Sign out
          </button>
        </aside>

        <div className="min-w-0">
          {/* Mobile header + tabs */}
          <div className="lg:hidden">
            <div className="flex items-center gap-3 mb-3.5">
              <span className="w-[42px] h-[42px] rounded-full bg-ink-deep text-white grid place-items-center font-bold shrink-0">{initials(user?.name, user?.email)}</span>
              <div className="min-w-0"><span className="block text-[13px] text-ink-muted">My account</span><span className="block font-semibold truncate">{user?.name || user?.email}</span></div>
            </div>
            <nav aria-label="Account" className="flex gap-[22px] overflow-x-auto no-scrollbar border-b border-line -mx-4 px-4 mb-5">
              {NAV.map((n) => (
                <Link key={n.href} href={n.href} aria-current={isActive(n.href) ? "page" : undefined}
                  className={`shrink-0 py-3 text-[14.5px] ${isActive(n.href) ? "font-semibold text-ink border-b-2 border-primary -mb-px" : "font-medium text-ink-muted"}`}>{n.label}</Link>
              ))}
            </nav>
          </div>

          {back && (
            <Link href={back.href} className="inline-flex items-center gap-1.5 text-[14.5px] font-semibold text-primary mb-4"><span className="material-symbols-outlined text-[20px]">arrow_back</span>{back.label}</Link>
          )}
          <div className="mb-6 lg:mb-7">
            <h1 className="font-display font-extrabold text-[28px] lg:text-[38px] leading-[1.08] tracking-[-0.02em]">{title}</h1>
            {sub && <p className="mt-2 text-[15px] lg:text-base text-ink-muted">{sub}</p>}
          </div>
          {children}
          <button type="button" onClick={() => signOut({ callbackUrl: "/" })} className="lg:hidden mt-10 flex items-center gap-3 py-3 font-semibold text-secondary">
            <span className="material-symbols-outlined text-[21px]">logout</span>Sign out
          </button>
        </div>
      </div>
    </main>
  );
}

/** Small reusable bits for account pages. */
export function Panel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`bg-white border border-line rounded-[20px] p-5 lg:p-7 ${className}`}>{children}</section>;
}

export function StatusDot({ label, color }: { label: string; color: string }) {
  return <span className="inline-flex items-center gap-2 text-sm font-semibold text-ink"><span className="w-2 h-2 rounded-full shrink-0" style={{ background: color }} />{label}</span>;
}

export function EmptyState({ icon, title, text, action }: { icon: string; title: string; text: string; action?: { href: string; label: string } }) {
  return (
    <div className="bg-white border border-line rounded-[20px] px-6 py-12 flex flex-col items-center text-center gap-3">
      <span className="w-14 h-14 rounded-2xl bg-tint text-primary grid place-items-center"><span className="material-symbols-outlined text-[28px]">{icon}</span></span>
      <h2 className="font-display font-bold text-xl">{title}</h2>
      <p className="text-ink-muted max-w-[40ch]">{text}</p>
      {action && <Link href={action.href} className="mt-2 h-12 px-5 rounded-xl bg-primary text-white font-semibold inline-flex items-center hover:bg-[#25168a]">{action.label}</Link>}
    </div>
  );
}
