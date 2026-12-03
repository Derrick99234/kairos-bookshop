"use client";

import Link from "next/link";
import { useSession, signOut } from "next-auth/react";
import { useRouter, usePathname } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { Wordmark } from "@/components/Header";
import { Icon, Spinner, ToastProvider } from "@/components/admin/ui";

type Counts = { toShip: number; books: number; missingPdf: number; unanswered: number };
type NavItem = { label: string; href: string; icon: string; count?: (c: Counts) => number; urgent?: boolean };

const groups: { label: string; items: NavItem[] }[] = [
  { label: "", items: [{ label: "Home", href: "/admin", icon: "home" }] },
  { label: "Sell", items: [
    { label: "Orders", href: "/admin/orders", icon: "receipt_long", count: (c) => c.toShip, urgent: true },
    { label: "Books", href: "/admin/books", icon: "menu_book", count: (c) => c.books },
    { label: "Categories", href: "/admin/categories", icon: "category" },
  ] },
  { label: "People", items: [
    { label: "Customers", href: "/admin/customers", icon: "group" },
    { label: "Messages", href: "/admin/contact", icon: "mail", count: (c) => c.unanswered, urgent: true },
    { label: "Newsletter", href: "/admin/newsletter", icon: "campaign" },
  ] },
  { label: "Publish", items: [{ label: "Blog", href: "/admin/blog", icon: "edit_note" }] },
];
const allItems = [...groups.flatMap((g) => g.items), { label: "Settings", href: "/admin/settings", icon: "settings" }];
const mobileTabs = [allItems[0], allItems[1], allItems[2], allItems[5]];

function isActive(pathname: string, href: string) {
  return href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(href + "/");
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const [counts, setCounts] = useState<Counts | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [jumpOpen, setJumpOpen] = useState(false);
  const isLoginPage = pathname === "/admin/login";
  const isAdmin = status === "authenticated" && session?.user?.role === "ADMIN";

  useEffect(() => {
    if (isLoginPage) return;
    if (status === "unauthenticated") router.push("/admin/login");
    else if (status === "authenticated" && session?.user?.role !== "ADMIN") router.push("/");
  }, [status, session, router, isLoginPage]);

  // Refresh the sidebar counts whenever the admin moves between screens.
  useEffect(() => {
    if (!isAdmin || isLoginPage) return;
    let live = true;
    fetch("/api/admin/counts").then((r) => (r.ok ? r.json() : null)).then((c) => live && c && setCounts(c)).catch(() => {});
    return () => { live = false; };
  }, [pathname, isAdmin, isLoginPage]);

  // Close the mobile menu after navigating.
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) { setLastPath(pathname); setMoreOpen(false); setJumpOpen(false); }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setJumpOpen(true); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (isLoginPage) return <>{children}</>;
  if (status === "loading" || !isAdmin) {
    return <div className="min-h-screen grid place-items-center bg-page text-sm text-ink-muted">Loading…</div>;
  }

  const navLink = (item: NavItem, compact = false) => {
    const on = isActive(pathname, item.href);
    const n = counts && item.count ? item.count(counts) : 0;
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={on ? "page" : undefined}
        className={`flex items-center gap-3 h-10 px-3 rounded-[10px] text-sm transition-colors ${on ? "bg-tint text-primary font-semibold" : "text-[#3d3a55] font-medium hover:bg-tint-2"} ${compact ? "h-12" : ""}`}
      >
        <Icon name={item.icon} fill={on} className="!text-[20px]" />
        <span>{item.label}</span>
        {n > 0 && <span className={`ml-auto text-[12.5px] font-semibold ${item.urgent ? "text-secondary" : "text-ink-muted"}`}>{n.toLocaleString()}</span>}
      </Link>
    );
  };

  const user = session!.user;
  const profile = (
    <div className="flex items-center gap-2.5 pt-3 px-2.5 border-t border-line">
      <span aria-hidden="true" className="w-9 h-9 rounded-full bg-primary text-white grid place-items-center font-bold text-sm shrink-0">{(user?.name || "A").charAt(0).toUpperCase()}</span>
      <span className="flex-1 min-w-0">
        <span className="block text-[13.5px] font-semibold truncate">{user?.name || "Admin"}</span>
        <span className="block text-xs text-ink-muted truncate">{user?.email}</span>
      </span>
      <button type="button" onClick={() => signOut({ callbackUrl: "/admin/login" })} aria-label="Sign out" title="Sign out" className="w-9 h-9 rounded-[10px] grid place-items-center text-ink-muted hover:bg-tint-2 hover:text-ink">
        <Icon name="logout" className="!text-[20px]" />
      </button>
    </div>
  );

  const nav = (compact = false) => (
    <>
      <div className="flex flex-col gap-4">
        {groups.map((g) => (
          <div key={g.label || "main"} className="flex flex-col gap-0.5">
            {g.label && <p className="px-3 mb-1 text-[11.5px] font-semibold tracking-[0.08em] uppercase text-[#6e6a88]">{g.label}</p>}
            {g.items.map((i) => navLink(i, compact))}
          </div>
        ))}
      </div>
      <div className="flex-1" />
      <div className="flex flex-col gap-0.5">
        {navLink(allItems[allItems.length - 1], compact)}
        <a href="/" target="_blank" rel="noopener" className="flex items-center gap-3 h-10 px-3 rounded-[10px] text-sm font-medium text-[#3d3a55] hover:bg-tint-2">
          <Icon name="open_in_new" className="!text-[20px]" />View store
        </a>
      </div>
      {profile}
    </>
  );

  return (
    <ToastProvider>
      <div className="min-h-screen bg-page text-ink lg:flex">
        {/* Desktop sidebar */}
        <aside className="print:hidden hidden lg:flex fixed inset-y-0 left-0 w-[248px] flex-col gap-[18px] px-3.5 pt-[22px] pb-4 bg-white border-r border-line z-40 overflow-y-auto">
          <Link href="/admin" aria-label="Admin home" className="flex items-end gap-2.5 px-2.5"><Wordmark size="sm" /><span className="text-xs font-semibold text-ink-muted pb-px">Admin</span></Link>
          <button type="button" onClick={() => setJumpOpen(true)} className="flex items-center gap-2.5 h-10 px-3 rounded-[10px] border border-line bg-page text-[13.5px] text-ink-muted hover:border-[#d9d5ea] text-left">
            <Icon name="search" className="!text-[19px]" /><span className="flex-1">Search or jump to…</span><span className="text-[11.5px] text-[#6e6a88]">Ctrl K</span>
          </button>
          {nav()}
        </aside>

        {/* Mobile top bar */}
        <header className="print:hidden lg:hidden sticky top-0 z-40 h-[60px] flex items-center justify-between pl-4 pr-2 bg-white border-b border-line">
          <Link href="/admin" aria-label="Admin home" className="flex items-end gap-2"><Wordmark size="sm" /><span className="text-[11.5px] font-semibold text-ink-muted">Admin</span></Link>
          <span className="flex">
            <button type="button" onClick={() => setJumpOpen(true)} aria-label="Search" className="w-11 h-11 grid place-items-center text-ink"><Icon name="search" /></button>
            <Link href="/admin/books/new" aria-label="Add a book" className="w-11 h-11 grid place-items-center text-primary"><Icon name="add_circle" /></Link>
          </span>
        </header>

        <main className="flex-1 min-w-0 lg:ml-[248px] print:ml-0 px-4 sm:px-6 lg:px-10 pt-5 lg:pt-8 pb-28 lg:pb-14">
          <div className="max-w-[1120px] mx-auto"><Suspense fallback={<Spinner />}>{children}</Suspense></div>
        </main>

        {/* Mobile bottom tabs */}
        <nav aria-label="Admin" className="print:hidden lg:hidden fixed bottom-0 inset-x-0 z-40 grid grid-cols-5 h-[68px] pb-1 bg-white border-t border-line">
          {mobileTabs.map((t) => {
            const on = isActive(pathname, t.href);
            const n = counts && t.count ? t.count(counts) : 0;
            return (
              <Link key={t.href} href={t.href} aria-current={on ? "page" : undefined} className={`relative flex flex-col items-center justify-center gap-0.5 text-[11.5px] ${on ? "text-primary font-semibold" : "text-ink-muted font-medium"}`}>
                <Icon name={t.icon} fill={on} />{t.label}
                {n > 0 && t.urgent && <span className="absolute top-2 right-[calc(50%-20px)] text-[10.5px] font-bold text-secondary">{n}</span>}
              </Link>
            );
          })}
          <button type="button" onClick={() => setMoreOpen(true)} className="flex flex-col items-center justify-center gap-0.5 text-[11.5px] font-medium text-ink-muted"><Icon name="menu" />More</button>
        </nav>

        {/* Mobile "More" drawer */}
        {moreOpen && (
          <div className="lg:hidden fixed inset-0 z-[100]" role="dialog" aria-modal="true" aria-label="Admin menu">
            <button type="button" aria-label="Close menu" className="absolute inset-0 bg-black/45" onClick={() => setMoreOpen(false)} />
            <div className="absolute inset-y-0 right-0 w-[300px] max-w-[85vw] bg-white flex flex-col gap-4 px-3.5 pt-4 pb-5 overflow-y-auto">
              <div className="flex items-center justify-between px-2"><span className="font-semibold">Menu</span>
                <button type="button" onClick={() => setMoreOpen(false)} aria-label="Close menu" className="w-11 h-11 grid place-items-center"><Icon name="close" /></button>
              </div>
              {nav(true)}
            </div>
          </div>
        )}

        {jumpOpen && <JumpTo onClose={() => setJumpOpen(false)} />}
      </div>
    </ToastProvider>
  );
}

/** Quick search: jump to a screen, or search orders, books or customers for what you typed. */
function JumpTo({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { inputRef.current?.focus(); }, []);

  const text = q.trim();
  const options = [
    ...(text ? [
      { label: `Find orders matching “${text}”`, icon: "receipt_long", href: `/admin/orders?group=all&q=${encodeURIComponent(text)}` },
      { label: `Find books matching “${text}”`, icon: "menu_book", href: `/admin/books?search=${encodeURIComponent(text)}` },
      { label: `Find customers matching “${text}”`, icon: "group", href: `/admin/customers?q=${encodeURIComponent(text)}` },
    ] : []),
    ...allItems.filter((i) => !text || i.label.toLowerCase().includes(text.toLowerCase())).map((i) => ({ label: `Go to ${i.label}`, icon: i.icon, href: i.href })),
    ...(!text || "add a book".includes(text.toLowerCase()) ? [{ label: "Add a book", icon: "add", href: "/admin/books/new" }] : []),
    ...(!text || "write a post".includes(text.toLowerCase()) ? [{ label: "Write a blog post", icon: "edit", href: "/admin/blog/new" }] : []),
  ];
  const go = (href: string) => { onClose(); router.push(href); };

  return (
    <div className="fixed inset-0 z-[150] flex items-start justify-center pt-[12vh] px-4" role="dialog" aria-modal="true" aria-label="Search or jump to">
      <button type="button" aria-label="Close search" className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full max-w-[560px] bg-white rounded-2xl shadow-[0_24px_60px_-20px_rgba(26,14,110,0.45)] overflow-hidden">
        <div className="flex items-center gap-3 px-4 border-b border-line">
          <Icon name="search" className="text-ink-muted" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => { setQ(e.target.value); setActive(0); }}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, options.length - 1)); }
              if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
              if (e.key === "Enter" && options[active]) go(options[active].href);
            }}
            placeholder="Type an order number, book, customer or screen"
            aria-label="Search"
            className="flex-1 h-14 bg-transparent outline-none text-[15px]"
          />
          <kbd className="text-[11.5px] text-ink-muted">Esc</kbd>
        </div>
        <ul className="max-h-[50vh] overflow-y-auto py-1.5">
          {options.map((o, i) => (
            <li key={o.href + o.label}>
              <button type="button" onMouseEnter={() => setActive(i)} onClick={() => go(o.href)} className={`w-full flex items-center gap-3 px-4 h-11 text-left text-sm ${i === active ? "bg-tint-2 text-primary" : "text-ink"}`}>
                <Icon name={o.icon} className="!text-[20px]" />{o.label}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
