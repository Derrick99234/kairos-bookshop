"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import { useState, useEffect, useRef } from "react";
import { useCurrency } from "@/lib/useCurrency";
import { useCartCount } from "@/lib/useCartCount";
import { DeliveryNote } from "./DeliveryNote";

const navLinks = [
  { label: "Home", href: "/", icon: "home" },
  { label: "Shop", href: "/books", icon: "menu_book" },
  { label: "Blog", href: "/blog", icon: "article" },
  { label: "About the Author", href: "/about-the-author", icon: "person" },
  { label: "Contact", href: "/contact", icon: "mail" },
];

export function Wordmark({ size = "md" }: { size?: "sm" | "md" }) {
  return (
    <span className="flex flex-col leading-[0.86] font-display font-extrabold" aria-hidden="true">
      <span className={`text-secondary italic tracking-[0.02em] ${size === "sm" ? "text-[21px]" : "text-[25px]"}`}>KAIROS</span>
      <span className={`text-primary tracking-[0.21em] ${size === "sm" ? "text-[10.5px]" : "text-[12.5px]"}`}>BOOKSHOP</span>
    </span>
  );
}

function useClickOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) close(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open, close]);
  return ref;
}

function SearchField({ className = "" }: { className?: string }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  return (
    <form
      role="search"
      onSubmit={(e) => { e.preventDefault(); if (q.trim()) router.push(`/books?search=${encodeURIComponent(q.trim())}`); }}
      className={`flex items-center gap-2.5 h-11 px-4 rounded-xl bg-tint-2 border border-line text-ink-muted focus-within:border-primary focus-within:bg-white transition-colors ${className}`}
    >
      <span className="material-symbols-outlined text-[20px]">search</span>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        type="search"
        placeholder="Search books"
        aria-label="Search books"
        className="flex-1 min-w-0 bg-transparent border-0 outline-none text-sm text-ink placeholder:text-ink-muted"
      />
    </form>
  );
}

export default function Header() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const [curOpen, setCurOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { currency, setCurrency } = useCurrency();
  const { cartCount } = useCartCount();
  const menuRef = useClickOutside(menuOpen, () => setMenuOpen(false));
  const curRef = useClickOutside(curOpen, () => setCurOpen(false));

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [mobileOpen]);

  // Close menus when the route changes (state adjusted during render, per React docs).
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setMobileOpen(false);
    setMenuOpen(false);
  }

  const isActive = (href: string) => pathname === href || (href !== "/" && pathname.startsWith(href));

  return (
    <>
      <div className="bg-ink text-page text-[12px] sm:text-[13px] text-center px-4 py-2 flex flex-col lg:flex-row lg:justify-center lg:gap-2 leading-snug">
        <span>Softcopies are delivered instantly to your library after payment.</span>
        <span className="hidden lg:inline text-lilac" aria-hidden="true">·</span>
        <DeliveryNote className="text-lilac" linkClassName="text-page font-semibold underline underline-offset-2 hover:no-underline" />
      </div>
      <header className="bg-white border-b border-line sticky top-0 w-full z-50">
        <div className="max-w-[1240px] mx-auto px-4 lg:px-8">
          <div className="flex items-center gap-2 lg:gap-7 h-[60px] lg:h-[72px]">
            <button onClick={() => setMobileOpen(true)} aria-label="Open menu" className="lg:hidden -ml-2.5 w-11 h-11 grid place-items-center text-ink">
              <span className="material-symbols-outlined">menu</span>
            </button>
            <Link href="/" aria-label="Kairos Bookshop home"><span className="lg:hidden"><Wordmark size="sm" /></span><span className="hidden lg:block"><Wordmark /></span></Link>

            <nav className="hidden lg:flex gap-6 text-[14.5px] font-medium" aria-label="Main">
              {navLinks.map((l) => (
                <Link key={l.href} href={l.href} className={isActive(l.href) ? "text-ink" : "text-ink-muted hover:text-ink transition-colors"} aria-current={isActive(l.href) ? "page" : undefined}>{l.label}</Link>
              ))}
            </nav>

            <SearchField className="hidden lg:flex flex-1 max-w-[380px] ml-auto" />

            <div className="flex items-center gap-1 ml-auto lg:ml-0">
              <div ref={curRef} className="relative hidden lg:block">
                <button onClick={() => setCurOpen(!curOpen)} aria-haspopup="listbox" aria-expanded={curOpen} className="flex items-center gap-0.5 px-2.5 py-2 text-[13px] font-semibold text-ink rounded-lg hover:bg-tint-2">
                  {currency === "NGN" ? "₦ NGN" : "$ USD"}<span className="material-symbols-outlined text-[18px]">expand_more</span>
                </button>
                {curOpen && (
                  <div role="listbox" className="absolute right-0 top-full mt-1 bg-white border border-line rounded-xl shadow-lg p-1 min-w-32 z-50">
                    {(["NGN", "USD"] as const).map((c) => (
                      <button key={c} role="option" aria-selected={currency === c} onClick={() => { setCurrency(c); setCurOpen(false); }} className={`w-full text-left px-3 py-2 rounded-lg text-sm hover:bg-tint-2 ${currency === c ? "font-semibold text-primary" : "text-ink"}`}>
                        {c === "NGN" ? "₦ Naira" : "$ US dollar"}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <Link href={session ? "/account/wishlist" : "/signin"} aria-label="Saved books" className="hidden lg:grid w-11 h-11 place-items-center text-ink rounded-full hover:bg-tint-2">
                <span className="material-symbols-outlined">favorite</span>
              </Link>
              {session ? (
                <div ref={menuRef} className="relative">
                  <button onClick={() => setMenuOpen(!menuOpen)} aria-label="Account menu" aria-expanded={menuOpen} className="w-11 h-11 grid place-items-center text-ink rounded-full hover:bg-tint-2">
                    <span className="material-symbols-outlined">person</span>
                  </button>
                  {menuOpen && (
                    <div className="absolute right-0 top-full mt-1 bg-white border border-line rounded-xl shadow-lg p-1.5 min-w-48 z-50">
                      <p className="text-sm font-semibold text-ink px-3 pt-1.5 pb-2 border-b border-line mb-1 truncate">{session.user?.name || session.user?.email}</p>
                      <Link href="/account" className="block text-sm text-ink px-3 py-2 rounded-lg hover:bg-tint-2">My account</Link>
                      <Link href="/account/orders" className="block text-sm text-ink px-3 py-2 rounded-lg hover:bg-tint-2">Orders</Link>
                      <Link href="/account/wishlist" className="block text-sm text-ink px-3 py-2 rounded-lg hover:bg-tint-2">Saved books</Link>
                      <button onClick={() => signOut()} className="w-full text-left text-sm text-secondary px-3 py-2 rounded-lg hover:bg-blush">Sign out</button>
                    </div>
                  )}
                </div>
              ) : (
                <Link href="/signin" aria-label="Sign in" className="w-11 h-11 grid place-items-center text-ink rounded-full hover:bg-tint-2">
                  <span className="material-symbols-outlined">person</span>
                </Link>
              )}
              <Link href="/cart" aria-label={`Cart, ${cartCount} items`} className="relative lg:ml-1 w-11 h-11 lg:w-auto lg:px-3.5 grid lg:flex place-items-center items-center gap-2 rounded-xl text-ink lg:bg-primary lg:text-white lg:font-semibold lg:text-sm hover:lg:bg-[#25168a] transition-colors">
                <span className="material-symbols-outlined text-[20px]">shopping_bag</span>
                <span className="hidden lg:inline">Cart ({cartCount})</span>
                {cartCount > 0 && <span className="lg:hidden absolute top-1.5 right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-white text-[11px] font-bold grid place-items-center">{cartCount}</span>}
              </Link>
            </div>
          </div>
          {/* The homepage hero has its own search, so skip the duplicate there. */}
          {pathname !== "/" && <SearchField className="lg:hidden mb-3" />}
        </div>
      </header>

      {/* Mobile menu */}
      <div className={`fixed inset-0 z-[100] lg:hidden transition-opacity duration-200 ${mobileOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"}`} aria-hidden={!mobileOpen}>
        <div className="absolute inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
        <div className={`absolute top-0 left-0 h-full w-80 max-w-[85vw] bg-white shadow-xl flex flex-col transition-transform duration-200 ease-out ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}>
          <div className="flex items-center justify-between px-5 h-[60px] border-b border-line">
            <Wordmark size="sm" />
            <button onClick={() => setMobileOpen(false)} aria-label="Close menu" className="w-11 h-11 grid place-items-center text-ink rounded-full hover:bg-tint-2">
              <span className="material-symbols-outlined">close</span>
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-4">
            <div className="space-y-1">
              {navLinks.map((l) => (
                <Link key={l.href} href={l.href} className={`flex items-center gap-3 text-[15px] py-3 px-4 rounded-xl ${isActive(l.href) ? "text-primary bg-tint font-semibold" : "text-ink hover:bg-tint-2"}`}>
                  <span className="material-symbols-outlined">{l.icon}</span>{l.label}
                </Link>
              ))}
            </div>
            <div className="mt-6 pt-6 border-t border-line space-y-1">
              <div className="flex gap-2 px-4 py-2">
                {(["NGN", "USD"] as const).map((c) => (
                  <button key={c} onClick={() => setCurrency(c)} aria-pressed={currency === c} className={`flex-1 h-11 rounded-xl text-sm font-semibold border ${currency === c ? "bg-primary text-white border-primary" : "text-ink border-line"}`}>{c === "NGN" ? "₦ NGN" : "$ USD"}</button>
                ))}
              </div>
              {session ? (
                <>
                  <Link href="/account" className="flex items-center gap-3 text-[15px] py-3 px-4 rounded-xl text-ink hover:bg-tint-2"><span className="material-symbols-outlined">person</span>My account</Link>
                  <Link href="/account/orders" className="flex items-center gap-3 text-[15px] py-3 px-4 rounded-xl text-ink hover:bg-tint-2"><span className="material-symbols-outlined">receipt_long</span>Orders</Link>
                  <Link href="/account/wishlist" className="flex items-center gap-3 text-[15px] py-3 px-4 rounded-xl text-ink hover:bg-tint-2"><span className="material-symbols-outlined">favorite</span>Saved books</Link>
                  <button onClick={() => signOut()} className="w-full flex items-center gap-3 text-[15px] py-3 px-4 rounded-xl text-secondary hover:bg-blush text-left"><span className="material-symbols-outlined">logout</span>Sign out</button>
                </>
              ) : (
                <Link href="/signin" className="flex items-center gap-3 text-[15px] py-3 px-4 rounded-xl text-ink hover:bg-tint-2"><span className="material-symbols-outlined">person</span>Sign in</Link>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
