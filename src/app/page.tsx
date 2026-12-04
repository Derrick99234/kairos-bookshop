"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCurrency } from "@/lib/useCurrency";
import { BookCard, CardSkeleton, SHORT_LABELS, getBestVariant, useBookActions, type Book } from "@/components/BookCard";
import { formatPrice, toCurrencyPrice } from "@/lib/price";

interface Category {
  id: string; name: string; slug: string; description: string; imageUrl: string; _count?: { books: number }; icon?: string;
}
interface BlogPost {
  id: string; title: string; slug: string; excerpt: string; author: string; category: string; imageUrl: string; content?: string;
}

const AUTHOR_PHOTO = "https://lh3.googleusercontent.com/aida-public/AB6AXuC-wa0buzS7xgoyHwvoJDEGPsfLL6L0n6ZswGrblmdyTerqkt4mHhN4BTKu3fu0MRT2J3fA2oH0WWDD5sSf3Jc6tmquP3ynaOfQMJIF_-oAeBV-lMtieXeAtnzCv91zComzGOuj35Touews4tVvsM9wczU4xjm-o5bDhf6Nw9yJv0K9tNNMDdCOTfP0zhViYzQN8_ltSqBgdDwyAmAfIbQ81cGiQ6Kb3jBy4_V2ELgvGAszfqP8jBWq3wTjc5fROaJ3HYhsS8-O5Ua0gzQ";

const CATEGORY_ICONS: Record<string, string> = {
  "Spiritual Growth": "self_improvement", "Prayer": "auto_stories", "Faith": "volunteer_activism",
  "Prophetic": "visibility", "Leadership": "groups", "Bible Study": "menu_book",
  "Marriage": "favorite", "Devotional": "wb_sunny", "Breakthrough": "bolt", "Deliverance": "shield",
  "Healing": "healing", "Spiritual Warfare": "swords", "Prosperity": "account_balance", "Revival": "local_fire_department",
  "Finances/Giving": "payments", "Personal Development": "trending_up", "Pastoral ministry and Church Growth": "domain",
};
const CATEGORY_LABELS: Record<string, string> = {
  "Pastoral ministry and Church Growth": "Pastoral Ministry & Church Growth",
  "Finances/Giving": "Finances & Giving",
};
const catLabel = (n: string) => CATEGORY_LABELS[n] || n;

const H2 = "font-display font-bold tracking-[-0.02em] text-[27px] lg:text-[38px] leading-[1.1] text-ink";

function decodeText(s: string) {
  return (s || "")
    .replace(/<[^>]+>/g, "")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .trim();
}
function readMins(p: BlogPost) {
  const words = decodeText(p.content || p.excerpt).split(/\s+/).length;
  return Math.max(2, Math.round(words / 220));
}
/* ---------- Page ---------- */
export default function Home() {
  const { currency, usdRate } = useCurrency();
  const { cardProps } = useBookActions();
  const router = useRouter();

  const [featured, setFeatured] = useState<Book[] | null>(null);
  const [recent, setRecent] = useState<Book[]>([]);
  const [total, setTotal] = useState(0);
  const [categories, setCategories] = useState<Category[]>([]);
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [tab, setTab] = useState<string>("all");
  const [tabBooks, setTabBooks] = useState<Record<string, Book[]>>({});

  const [search, setSearch] = useState("");
  const [results, setResults] = useState<Book[]>([]);
  const [searching, setSearching] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);

  const [email, setEmail] = useState("");
  const [subscribed, setSubscribed] = useState(false);
  const railRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/books?featured=true&sort=featured&limit=4").then((r) => r.json()).then((d) => setFeatured(d.books || [])).catch(() => setFeatured([]));
    fetch("/api/books?limit=24").then((r) => r.json()).then((d) => { setRecent(d.books || []); setTotal(d.total || 0); }).catch(() => {});
    fetch("/api/categories").then((r) => r.json()).then((cats) => {
      const list = (Array.isArray(cats) ? cats : []).filter((c: Category) => (c._count?.books || 0) > 0);
      setCategories(list.sort((a: Category, b: Category) => (b._count?.books || 0) - (a._count?.books || 0)));
    }).catch(() => {});
    fetch("/api/blog").then((r) => r.json()).then((d) => setPosts(Array.isArray(d) ? d.slice(0, 3) : [])).catch(() => {});
  }, []);

  useEffect(() => {
    if (tab === "all" || tabBooks[tab]) return;
    fetch(`/api/books?category=${tab}&limit=4`).then((r) => r.json())
      .then((d) => setTabBooks((prev) => ({ ...prev, [tab]: d.books || [] }))).catch(() => {});
  }, [tab, tabBooks]);

  useEffect(() => {
    const q = search.trim();
    if (q.length < 2) return;
    const t = setTimeout(() => {
      fetch(`/api/books?search=${encodeURIComponent(q)}&limit=5`).then((r) => r.json())
        .then((d) => setResults(d.books || [])).catch(() => setResults([])).finally(() => setSearching(false));
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    if (activeIdx >= 0 && results[activeIdx]) { router.push(`/books/${results[activeIdx].slug}`); return; }
    if (search.trim()) router.push(`/books?search=${encodeURIComponent(search.trim())}`);
  }

  async function subscribe(e: React.FormEvent) {
    e.preventDefault();
    if (!email) return;
    await fetch("/api/newsletter", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) }).catch(() => {});
    setSubscribed(true);
    setEmail("");
  }

  // Derived data
  const tabCats = categories.slice(0, 4);
  const shownBooks = tab === "all" ? featured : tabBooks[tab] ?? null;
  const covers = Array.from(new Set([...(featured || []), ...recent].filter((b) => b.imageUrl).map((b) => b.imageUrl))).slice(0, 5);
  const fan = covers.length === 5 ? [covers[1], covers[2], covers[0], covers[3], covers[4]] : covers;
  const peek = (catName: string) => recent.find((b) => b.category.name === catName && b.imageUrl)?.imageUrl;
  const newRelease = featured?.[0];
  const bookCount = total || recent.length;


  return (
    <main className="bg-page text-ink">
      {/* ---------- Hero ---------- */}
      <section className="max-w-[1240px] mx-auto px-4 lg:px-8 pt-4 lg:pt-6">
        <div className="relative overflow-hidden rounded-3xl lg:rounded-[28px] bg-ink-deep text-white flex flex-col lg:flex-row gap-6 px-[22px] pt-[30px] lg:px-14 lg:pt-16">
          <div aria-hidden="true" className="absolute inset-0 pointer-events-none" style={{ background: "radial-gradient(600px 380px at 85% 20%, rgba(219,50,51,0.38), transparent 60%), radial-gradient(500px 400px at 0% 100%, rgba(140,128,255,0.35), transparent 60%)" }} />
          <div className="relative z-10 flex-none lg:flex-1 min-w-0 flex flex-col gap-[18px] lg:gap-6 lg:pb-16">
            {newRelease && (
              <Link href={`/books/${newRelease.slug}`} className="self-start inline-flex items-center gap-1.5 text-[13px] lg:text-sm text-lilac hover:text-white transition-colors">
                <span>New release: <span className="capitalize">{newRelease.title.toLowerCase()}</span></span>
                <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
              </Link>
            )}
            <h1 className="font-display font-extrabold text-[38px] lg:text-[62px] leading-[1.03] tracking-[-0.02em] text-balance">
              Books that build your <span className="text-rose underline decoration-[#db3233] decoration-4 lg:decoration-[5px] underline-offset-[6px] lg:underline-offset-8">faith</span>, prayer life and purpose.
            </h1>
            <p className="text-[15.5px] lg:text-[17px] text-lilac max-w-[52ch]">
              Teachings from Dr. Isaiah Macwealth on prayer, faith, breakthrough and church growth. Read on any device the moment you pay, or get a printed copy delivered.
            </p>

            {/* Search */}
            <div className="relative max-w-[560px]">
              <form onSubmit={submitSearch} role="search" className="flex items-center gap-1.5 bg-white rounded-2xl p-1.5 shadow-[0_20px_50px_-18px_rgba(0,0,0,0.55)]">
                <span className="material-symbols-outlined ml-2.5 text-[#6e6a88]">search</span>
                <input
                  value={search}
                  onChange={(e) => {
                    const v = e.target.value;
                    setSearch(v);
                    setActiveIdx(-1);
                    if (v.trim().length < 2) { setResults([]); setShowResults(false); setSearching(false); }
                    else { setSearching(true); setShowResults(true); }
                  }}
                  onFocus={() => search.trim().length >= 2 && setShowResults(true)}
                  onBlur={() => setTimeout(() => setShowResults(false), 200)}
                  onKeyDown={(e) => {
                    if (!results.length) return;
                    if (e.key === "ArrowDown") { e.preventDefault(); setActiveIdx((i) => (i + 1) % results.length); }
                    if (e.key === "ArrowUp") { e.preventDefault(); setActiveIdx((i) => (i - 1 + results.length) % results.length); }
                    if (e.key === "Escape") setShowResults(false);
                  }}
                  type="search" autoComplete="off" aria-label="Search books"
                  placeholder="Try prayer, faith or church growth"
                  className="flex-1 min-w-0 border-0 outline-none bg-transparent text-base text-ink px-1.5 py-3 placeholder:text-[#8a86a3]"
                />
                <button type="submit" className="bg-secondary text-white font-semibold text-[15px] px-4 lg:px-[22px] py-[13px] rounded-xl hover:brightness-110 active:scale-[0.97] transition">Search</button>
              </form>
              {showResults && (
                <div className="absolute left-0 right-0 top-full mt-2 bg-white text-ink border border-line rounded-2xl shadow-[0_24px_60px_-20px_rgba(26,14,110,0.45)] overflow-hidden z-30">
                  {searching ? (
                    <p className="p-4 text-sm text-ink-muted">Searching…</p>
                  ) : results.length === 0 ? (
                    <p className="p-4 text-sm text-ink-muted">No books match &ldquo;{search}&rdquo;. Try a topic like prayer or faith.</p>
                  ) : (
                    <>
                      {results.map((b, i) => {
                        const v = getBestVariant(b);
                        return (
                          <Link key={b.id} href={`/books/${b.slug}`} className={`flex items-center gap-3 px-3.5 py-2 transition-colors ${i === activeIdx ? "bg-tint-2" : "hover:bg-tint-2"}`}>
                            {b.imageUrl ? <img src={b.imageUrl} alt="" className="w-[34px] h-[46px] object-cover rounded shrink-0" /> : <span className="w-[34px] h-[46px] rounded bg-tint-2 shrink-0" />}
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-semibold leading-tight truncate capitalize">{b.title.toLowerCase()}</span>
                              <span className="block text-[12.5px] text-ink-muted truncate">{catLabel(b.category.name)}</span>
                            </span>
                            {v && <span className="text-[13.5px] font-semibold whitespace-nowrap">{formatPrice(toCurrencyPrice(v.price, v.priceUsd || 0, currency, usdRate), currency)}</span>}
                          </Link>
                        );
                      })}
                      <Link href={`/books?search=${encodeURIComponent(search.trim())}`} className="block px-3.5 py-3 border-t border-line text-[13.5px] font-semibold text-primary hover:bg-tint-2">See all results for &ldquo;{search.trim()}&rdquo;</Link>
                    </>
                  )}
                </div>
              )}
            </div>

          </div>

          {/* Cover fan */}
          <div aria-hidden="true" className="relative flex-none lg:flex-1 min-w-0 h-[196px] lg:h-[470px] self-stretch lg:self-end">
            <div className="hidden lg:flex absolute z-10 top-4 right-0 bg-white text-ink rounded-[14px] px-4 py-3 shadow-[0_24px_60px_-20px_rgba(26,14,110,0.45)] gap-2.5 items-center text-[13px]">
              <span className="material-symbols-outlined text-secondary" style={{ fontVariationSettings: "'FILL' 1" }}>download_for_offline</span>
              <div><b className="block text-sm">Instant download</b>Softcopies go to your library</div>
            </div>
            {fan.map((src, i) => {
              // Side covers 112/172px wide, centred ±50/±96 (mobile) and ±72/±138 (desktop) so the fan stays inside its column.
              const pos = [
                "-translate-x-[152px] lg:-translate-x-[224px] -rotate-12",
                "-translate-x-[106px] lg:-translate-x-[158px] -rotate-5 -translate-y-3 lg:-translate-y-5",
                "-translate-x-1/2 -translate-y-6 lg:-translate-y-[44px] z-[3] !w-[136px] lg:!w-[210px]",
                "-translate-x-[6px] lg:-translate-x-[14px] rotate-5 -translate-y-3 lg:-translate-y-5 z-[2]",
                "translate-x-[40px] lg:translate-x-[52px] rotate-12 z-[1]",
              ][fan.length === 5 ? i : 2];
              return <img key={src} src={src} alt="" className={`absolute -bottom-6 lg:-bottom-[30px] left-1/2 w-[112px] lg:w-[172px] aspect-[3/4.2] object-cover rounded-[4px_8px_8px_4px] lg:rounded-[6px_10px_10px_6px] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.6)] ${pos}`} />;
            })}
          </div>
        </div>
      </section>

      {/* ---------- Topic shortcuts (mobile) ---------- */}
      {categories.length > 0 && (
        <div className="lg:hidden flex gap-2 overflow-x-auto no-scrollbar px-4 pt-7">
          {categories.slice(0, 6).map((c, i) => (
            <Link key={c.id} href={`/books?category=${c.id}`} className={`shrink-0 flex items-center gap-2 h-11 px-4 rounded-xl text-sm font-semibold ${i === 0 ? "bg-primary text-white" : "bg-white border border-line text-ink"}`}>
              <span className={`material-symbols-outlined text-[19px] ${i === 0 ? "" : "text-primary"}`}>{c.icon || CATEGORY_ICONS[c.name] || "category"}</span>
              {SHORT_LABELS[c.name] || c.name}
            </Link>
          ))}
        </div>
      )}

      {/* ---------- Featured ---------- */}
      <section className="max-w-[1240px] mx-auto px-4 lg:px-8 pt-10 lg:pt-20">
        <div className="flex justify-between items-end gap-4 flex-wrap mb-4 lg:mb-5">
          <div>
            <h2 className={H2}>Start with these</h2>
            <p className="hidden lg:block mt-1.5 text-ink-muted">Hand-picked titles from Dr. Macwealth.</p>
          </div>
          <Link href="/books" className="font-semibold text-sm lg:text-[15px] text-primary inline-flex items-center gap-1.5 group">
            <span className="hidden lg:inline">Browse all books</span><span className="lg:hidden">See all</span>
            <span className="material-symbols-outlined text-[20px] transition-transform group-hover:translate-x-1">arrow_forward</span>
          </Link>
        </div>
        <div role="tablist" aria-label="Filter featured books by topic" className="hidden lg:flex gap-7 border-b border-line mb-7 text-[14.5px] font-medium overflow-x-auto no-scrollbar">
          {[{ id: "all", name: "All" }, ...tabCats].map((c) => (
            <button key={c.id} role="tab" aria-selected={tab === c.id} onClick={() => setTab(c.id)}
              className={`py-3 -mb-px border-b-2 whitespace-nowrap transition-colors ${tab === c.id ? "text-ink border-primary" : "text-ink-muted border-transparent hover:text-ink"}`}>
              {c.id === "all" ? "All" : SHORT_LABELS[c.name] || c.name}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-3.5 gap-y-6 lg:gap-x-6 lg:gap-y-9">
          {shownBooks === null
            ? Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)
            : shownBooks.length === 0
              ? <p className="col-span-full text-ink-muted py-8">No books here yet. <Link href="/books" className="text-primary font-semibold">Browse the full catalogue</Link></p>
              : shownBooks.map((b) => <BookCard key={b.id} {...cardProps(b)} />)}
        </div>
      </section>

      {/* ---------- How it works ---------- */}
      <section className="max-w-[1240px] mx-auto px-4 lg:px-8 pt-11 lg:pt-[88px]">
        <div className="relative overflow-hidden flex flex-col lg:flex-row gap-7 lg:gap-14 lg:items-center rounded-[20px] lg:rounded-3xl bg-white border border-line p-5 pt-6 lg:p-12">
          <div aria-hidden="true" className="absolute -right-24 -top-24 w-72 h-72 rounded-full bg-tint/70 pointer-events-none" />
          <div className="relative lg:w-[340px] lg:shrink-0">
            <h2 className="font-display font-bold tracking-[-0.02em] text-[26px] lg:text-[36px] leading-[1.08]">
              From checkout to first page in <span className="text-primary">under two minutes</span>
            </h2>
            <p className="mt-3 text-[14.5px] lg:text-[15.5px] text-ink-muted">No waiting for delivery. Softcopies stay in your account, so you can download them again on any device.</p>
            <Link href="/books" className="mt-5 inline-flex items-center gap-2 h-12 px-5 rounded-xl bg-primary text-white text-[15px] font-semibold hover:bg-[#25168a] transition-colors group">
              Browse softcopies<span className="material-symbols-outlined text-[20px] transition-transform group-hover:translate-x-1">arrow_forward</span>
            </Link>
          </div>
          <ol className="relative flex-1 min-w-0 grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
            {[
              ["menu_book", "Pick a softcopy", "Open any book and choose the softcopy format."],
              ["credit_card", "Pay with Paystack", "Card, bank transfer or USSD, in naira or dollars."],
              ["download", "Download and read", "The PDF lands in your library the moment you pay."],
            ].map(([icon, title, text], i, all) => {
              const last = i === all.length - 1;
              return (
                <li key={title} className="relative flex lg:flex-col gap-4 lg:gap-5">
                  {!last && (
                    <>
                      <span aria-hidden="true" className="hidden lg:block absolute top-7 left-[68px] -right-6 border-t-2 border-dashed border-line" />
                      <span aria-hidden="true" className="lg:hidden absolute left-7 top-[64px] -bottom-5 border-l-2 border-dashed border-line" />
                    </>
                  )}
                  <span className={`relative shrink-0 w-14 h-14 rounded-2xl grid place-items-center ${last ? "bg-secondary text-white shadow-[0_12px_28px_-12px_rgba(183,20,30,0.7)]" : "bg-tint text-primary"}`}>
                    <span className="material-symbols-outlined text-[26px]">{icon}</span>
                  </span>
                  <div className="pt-1 lg:pt-0">
                    <b className="block text-[16px] lg:text-[17px] text-ink"><span className="font-display text-ink-muted/60 mr-1.5">{i + 1}.</span>{title}</b>
                    <p className="mt-1 lg:mt-1.5 text-[14px] text-ink-muted leading-relaxed">{text}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* ---------- Topics ---------- */}
      {categories.length > 0 && (
        <section className="max-w-[1240px] mx-auto px-4 lg:px-8 pt-11 lg:pt-[88px]">
          <div className="flex justify-between items-end gap-4 flex-wrap mb-[18px] lg:mb-7">
            <h2 className={H2}>Find a book for where you are</h2>
            <Link href="/books" className="hidden lg:inline-flex font-semibold text-[15px] text-primary items-center gap-1.5 group">All topics<span className="material-symbols-outlined text-[20px] transition-transform group-hover:translate-x-1">arrow_forward</span></Link>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 lg:gap-3.5">
            {categories.slice(0, 7).map((c, i) => {
              const img = peek(c.name);
              const big = i === 0;
              return (
                <Link key={c.id} href={`/books?category=${c.id}`}
                  className={`relative overflow-hidden flex flex-col justify-between gap-5 lg:gap-8 min-h-[120px] lg:min-h-[160px] p-4 lg:p-[22px] rounded-2xl lg:rounded-[18px] transition-all hover:-translate-y-0.5 hover:shadow-[0_8px_24px_-8px_rgba(49,31,164,0.25)] ${big ? "col-span-2 bg-primary text-white" : "bg-white border border-line text-ink hover:border-primary/40"}`}>
                  <span className={`w-[42px] h-[42px] lg:w-[46px] lg:h-[46px] rounded-xl grid place-items-center ${big ? "bg-white/15" : "bg-tint text-primary"}`}>
                    <span className="material-symbols-outlined">{c.icon || CATEGORY_ICONS[c.name] || "category"}</span>
                  </span>
                  <div className={big ? "max-w-[60%]" : "max-w-[70%]"}>
                    <b className={`block leading-snug ${big ? "text-base lg:text-lg" : "text-[15px] lg:text-base"}`}>{catLabel(c.name)}</b>
                    <span className={`text-[13px] lg:text-[13.5px] ${big ? "text-lilac" : "text-ink-muted"}`}>{c._count?.books} {c._count?.books === 1 ? "book" : "books"}</span>
                  </div>
                  {img && (
                    <img src={img} alt="" aria-hidden="true"
                      className={`absolute aspect-[3/4] object-cover rounded-md shadow-[0_12px_30px_-10px_rgba(0,0,0,0.5)] transition-transform duration-300 ${big ? "right-5 lg:right-6 -bottom-8 w-[86px] lg:w-[104px] rotate-[10deg]" : "-right-3.5 -bottom-6 w-[64px] lg:w-[78px] rotate-12"}`} />
                  )}
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* ---------- Recently added ---------- */}
      {recent.length > 0 && (
        <section className="max-w-[1240px] mx-auto pt-11 lg:pt-[88px]">
          <div className="flex justify-between items-end gap-4 mb-[18px] lg:mb-7 px-4 lg:px-8">
            <h2 className={H2}>Recently added</h2>
            <div className="hidden lg:flex gap-2">
              {[["chevron_left", -1, "Scroll left"], ["chevron_right", 1, "Scroll right"]].map(([icon, dir, label]) => (
                <button key={icon} type="button" aria-label={label as string} onClick={() => railRef.current?.scrollBy({ left: (dir as number) * railRef.current.clientWidth * 0.8, behavior: "smooth" })}
                  className="w-11 h-11 rounded-full border border-line bg-white grid place-items-center hover:bg-tint-2">
                  <span className="material-symbols-outlined">{icon}</span>
                </button>
              ))}
            </div>
            <Link href="/books" className="lg:hidden font-semibold text-sm text-primary">See all</Link>
          </div>
          <div ref={railRef} className="grid grid-flow-col auto-cols-[140px] lg:auto-cols-[calc((100%-64px-96px)/5)] gap-3.5 lg:gap-6 overflow-x-auto no-scrollbar snap-x snap-mandatory px-4 lg:px-8 scroll-px-4 lg:scroll-px-8">
            {recent.slice(0, 10).map((b) => (
              <div key={b.id} className="snap-start"><BookCard {...cardProps(b)} compact /></div>
            ))}
          </div>
        </section>
      )}

      {/* ---------- Author ---------- */}
      <section className="max-w-[1240px] mx-auto px-4 lg:px-8 pt-12 lg:pt-[88px]">
        <div className="flex flex-col lg:flex-row gap-[22px] lg:gap-16 lg:items-center">
          <div className="relative lg:flex-1 w-full max-w-[520px] aspect-square rounded-3xl lg:rounded-[28px] overflow-hidden bg-gradient-to-br from-primary-container to-ink-deep">
            <img src={AUTHOR_PHOTO} alt="Dr. Isaiah Macwealth" className="absolute inset-0 w-full h-full object-cover" />
            <div className="absolute left-1/2 bottom-4 lg:bottom-[22px] -translate-x-1/2 bg-white text-ink rounded-[14px] lg:rounded-2xl px-4 py-2.5 lg:px-5 lg:py-3 text-center whitespace-nowrap shadow-[0_24px_60px_-20px_rgba(26,14,110,0.45)]">
              <b className="block font-display text-base lg:text-lg">Dr. Isaiah Macwealth</b>
              <span className="text-xs lg:text-[13px] text-ink-muted">Author · Senior Pastor, Gospel Pillars Intl.</span>
            </div>
          </div>
          <div className="lg:flex-1 min-w-0 flex flex-col gap-3.5 lg:gap-[18px]">
            <span className="text-[11px] lg:text-xs font-semibold tracking-[0.12em] uppercase text-secondary">Meet the author</span>
            <h2 className="font-display font-bold tracking-[-0.02em] text-[28px] lg:text-[42px] leading-[1.1]">Teaching that has reached believers in many nations</h2>
            <p className="text-ink-muted text-[15px] lg:text-base max-w-[60ch]">Dr. Isaiah Macwealth, also known as Isaiah Wealth, is a renowned author, philanthropist and Senior Pastor of Gospel Pillars International Churches. He founded the OneSound Revival Fellowship, which runs a TV house, a Bible college and a charity foundation.</p>
            <blockquote className="my-1 p-4 lg:px-[22px] lg:py-5 rounded-[14px] lg:rounded-2xl bg-blush text-[15px] lg:text-[16.5px] leading-relaxed">
              <span className="material-symbols-outlined hidden lg:block text-secondary text-[30px] mb-1.5" style={{ fontVariationSettings: "'FILL' 1" }}>format_quote</span>
              Each book is written to blend biblical accuracy with practical application, so you can live what you read.
            </blockquote>
            <div className="hidden lg:grid grid-cols-3 gap-3">
              {[[bookCount ? `${bookCount}` : "70+", "Books published"], [`${categories.length || 9}`, "Topics covered"], ["2", "Formats per title"]].map(([n, l]) => (
                <div key={l} className="border-t-2 border-line pt-2.5"><b className="block font-display text-[30px] text-primary">{n}</b><span className="text-[13px] text-ink-muted">{l}</span></div>
              ))}
            </div>
            <div className="flex gap-2.5 flex-wrap pt-1.5">
              <Link href="/books" className="h-[50px] px-6 rounded-xl bg-primary text-white font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#25168a] transition-colors flex-1 lg:flex-none">Explore his books<span className="material-symbols-outlined text-[20px]">arrow_forward</span></Link>
              <Link href="/about-the-author" className="hidden lg:inline-flex h-[50px] px-6 rounded-xl border border-line bg-white text-ink font-semibold items-center hover:bg-tint-2 transition-colors">Read his story</Link>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- Testimonials ---------- */}
      <section className="max-w-[1240px] mx-auto px-4 lg:px-8 pt-12 lg:pt-[88px]">
        <h2 className={`${H2} mb-[18px] lg:mb-7`}>What readers are saying</h2>
        <div className="flex lg:grid lg:grid-cols-[1.3fr_1fr_1fr] gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory -mx-4 px-4 lg:mx-0 lg:px-0">
          {[
            { name: "Samuel O.", place: "Lagos, Nigeria", text: "Getting Results in Prayer changed how I pray every morning. I stopped rushing and started seeing answers." },
            { name: "Anabelle A.", place: "London, UK", text: "The Realm of Faith has real depth of revelation. It's my daily companion now." },
            { name: "David M.", place: "Houston, USA", text: "As a pastor, The Purpose of Your Church gave our leadership team a clear plan for growth." },
          ].map((t, i) => (
            <figure key={t.name} className={`snap-start shrink-0 w-[85%] lg:w-auto m-0 p-6 lg:p-7 rounded-[20px] flex flex-col gap-4 lg:gap-[18px] ${i === 0 ? "bg-ink-deep text-white" : "bg-white border border-line"}`}>
              <div className={`flex ${i === 0 ? "text-[#f2b53a]" : "text-[#e8a317]"}`} aria-label="5 out of 5 stars">
                {Array.from({ length: 5 }).map((_, s) => <span key={s} className="material-symbols-outlined text-[18px]" style={{ fontVariationSettings: "'FILL' 1" }}>star</span>)}
              </div>
              <blockquote className={`m-0 ${i === 0 ? "font-display text-[19px] lg:text-[21px] leading-[1.45] font-medium" : "text-[15.5px]"}`}>&ldquo;{t.text}&rdquo;</blockquote>
              <figcaption className="mt-auto flex items-center gap-2.5 text-sm">
                <span className={`w-10 h-10 rounded-full grid place-items-center font-bold ${i === 0 ? "bg-white/15" : "bg-tint text-primary"}`}>{t.name.charAt(0)}</span>
                <div>{t.name}<span className={`block text-[13px] ${i === 0 ? "text-lilac" : "text-ink-muted"}`}>{t.place}</span></div>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* ---------- Blog ---------- */}
      {posts.length > 0 && (
        <section className="max-w-[1240px] mx-auto px-4 lg:px-8 pt-11 lg:pt-[88px]">
          <div className="flex justify-between items-end gap-4 mb-[18px] lg:mb-7">
            <h2 className={H2}>Latest insights</h2>
            <Link href="/blog" className="font-semibold text-sm lg:text-[15px] text-primary inline-flex items-center gap-1.5 group">Read the blog<span className="material-symbols-outlined text-[20px] transition-transform group-hover:translate-x-1">arrow_forward</span></Link>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-4 lg:gap-7">
            {(() => {
              const [first, ...rest] = posts;
              const Img = ({ p, cls }: { p: BlogPost; cls: string }) => p.imageUrl
                ? <img src={p.imageUrl} alt="" loading="lazy" className={`object-cover ${cls}`} />
                : <span className={`grid place-items-center bg-ink-deep text-white font-display font-bold text-center p-3 ${cls}`}>{p.category}</span>;
              return (
                <>
                  <Link href={`/blog/${first.slug}`} className="group flex flex-col gap-2.5 lg:gap-3.5 text-ink pb-4 lg:pb-0 border-b border-line lg:border-0">
                    <div className="rounded-[14px] lg:rounded-[18px] overflow-hidden aspect-video bg-tint-2"><Img p={first} cls="w-full h-full transition-transform duration-500 group-hover:scale-[1.03]" /></div>
                    <span className="text-xs lg:text-[13px] text-ink-muted"><b className="text-secondary font-semibold tracking-[0.06em] uppercase text-[11px] lg:text-xs">{first.category}</b> · {readMins(first)} min read</span>
                    <h3 className="font-display font-bold text-[20px] lg:text-[25px] leading-[1.2] group-hover:text-primary transition-colors">{first.title}</h3>
                    <p className="hidden lg:block text-ink-muted line-clamp-2">{decodeText(first.excerpt)}</p>
                  </Link>
                  <div className="flex flex-col">
                    {rest.map((p, i) => (
                      <Link key={p.id} href={`/blog/${p.slug}`} className={`group flex gap-3.5 lg:gap-4 items-center text-ink py-4 lg:py-[18px] ${i < rest.length - 1 ? "border-b border-line" : ""} ${i === 0 ? "lg:pt-0" : ""}`}>
                        <span className="w-24 lg:w-[132px] aspect-[4/3] rounded-[10px] lg:rounded-xl overflow-hidden shrink-0 bg-tint-2 block"><Img p={p} cls="w-full h-full" /></span>
                        <div className="flex flex-col gap-1 lg:gap-1.5 min-w-0">
                          <span className="text-[11px] lg:text-xs text-ink-muted"><b className="text-secondary font-semibold tracking-[0.06em] uppercase">{p.category}</b> · {readMins(p)} min</span>
                          <b className="text-[15px] lg:font-display lg:text-[17.5px] leading-[1.25] line-clamp-2 group-hover:text-primary transition-colors">{p.title}</b>
                        </div>
                      </Link>
                    ))}
                  </div>
                </>
              );
            })()}
          </div>
        </section>
      )}

      {/* ---------- Newsletter ---------- */}
      <section className="max-w-[1240px] mx-auto px-4 lg:px-8 pt-8 lg:pt-[88px] pb-12 lg:pb-24">
        <div className="flex flex-col lg:flex-row gap-3 lg:gap-8 lg:items-center rounded-[22px] lg:rounded-[28px] bg-blush px-5 py-[26px] lg:px-14 lg:py-[52px]">
          <div className="lg:flex-[1.2] min-w-0">
            <h2 className="font-display font-bold tracking-[-0.02em] text-[25px] lg:text-[38px] leading-tight">Hear about new books first</h2>
            <p className="mt-2 lg:mt-2.5 text-ink-muted text-[14.5px] lg:text-[15px]">New releases, launch prices and a short devotional from Dr. Macwealth, about twice a month.</p>
          </div>
          <div className="lg:flex-1 min-w-0">
            {subscribed ? (
              <p className="flex items-center gap-2.5 font-semibold text-[#127a4a] bg-white px-4 py-3.5 rounded-xl" role="status">
                <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>mark_email_read</span>You&apos;re subscribed. Thank you!
              </p>
            ) : (
              <form onSubmit={subscribe} className="flex flex-col gap-2.5">
                <div className="flex flex-col sm:flex-row gap-2">
                  <label htmlFor="home-newsletter" className="sr-only">Email address</label>
                  <input id="home-newsletter" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com"
                    className="flex-1 min-w-0 h-[50px] lg:h-[54px] rounded-xl border border-line bg-white px-4 text-[15px] text-ink outline-none focus:border-primary focus:ring-4 focus:ring-primary/10" />
                  <button type="submit" className="h-[50px] lg:h-[54px] px-6 rounded-xl bg-secondary text-white font-semibold text-[15px] hover:brightness-110 active:scale-[0.98] transition">Subscribe</button>
                </div>
                <span className="text-[13px] text-ink-muted">No spam. Unsubscribe in one click.</span>
              </form>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
