"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { BookCard, CardSkeleton, SHORT_LABELS, useBookActions, type Book } from "@/components/BookCard";

interface Category { id: string; name: string; slug: string; _count?: { books: number } }

const PAGE_SIZE = 16;
const FULL_LABELS: Record<string, string> = { "Pastoral ministry and Church Growth": "Pastoral Ministry & Church Growth", "Finances/Giving": "Finances & Giving" };
const SORTS = [["newest", "Newest"], ["oldest", "Oldest"], ["featured", "Featured"]] as const;
type Format = "" | "softcopy" | "printed";

interface Filters { category: string; format: Format; audio: boolean; sort: string }

function buildQuery(f: Filters & { search: string; page: number }, limit = PAGE_SIZE) {
  const p = new URLSearchParams();
  if (f.search) p.set("search", f.search);
  if (f.category) p.set("category", f.category);
  if (f.format) p.set("format", f.format);
  if (f.audio) p.set("audio", "1");
  p.set("sort", f.sort);
  p.set("page", String(f.page));
  p.set("limit", String(limit));
  return p.toString();
}

/* ---------- Filter controls (shared by sidebar and mobile sheet) ---------- */
const H3 = "mb-1.5 text-[13px] font-semibold tracking-[0.08em] uppercase text-ink-muted";

function Radio({ checked, onChange, label, count, name }: { checked: boolean; onChange: () => void; label: string; count?: number; name: string }) {
  return (
    <label className="flex items-center gap-2.5 py-2 cursor-pointer group">
      <input type="radio" name={name} checked={checked} onChange={onChange} className="peer sr-only" />
      <span className={`w-[18px] h-[18px] shrink-0 rounded-full box-border transition-all peer-focus-visible:ring-[3px] peer-focus-visible:ring-tint ${checked ? "border-[5px] border-primary" : "border-[1.5px] border-lilac group-hover:border-primary"}`} />
      <span className={`flex-1 text-[14.5px] ${checked ? "text-ink font-semibold" : "text-[#3d3a55] group-hover:text-ink"}`}>{label}</span>
      {count !== undefined && <span className="text-[13px] text-[#8a86a3]">{count}</span>}
    </label>
  );
}

function Check({ checked, onChange, label, sub }: { checked: boolean; onChange: () => void; label: string; sub: string }) {
  return (
    <label className="flex items-start gap-2.5 py-2 cursor-pointer group">
      <input type="checkbox" checked={checked} onChange={onChange} className="peer sr-only" />
      <span className={`mt-0.5 w-[18px] h-[18px] shrink-0 rounded-[5px] grid place-items-center transition-colors peer-focus-visible:ring-[3px] peer-focus-visible:ring-tint ${checked ? "bg-primary text-white" : "border-[1.5px] border-lilac group-hover:border-primary"}`}>
        {checked && <span className="material-symbols-outlined text-[14px]">check</span>}
      </span>
      <span><span className="block text-[14.5px] text-ink">{label}</span><span className="text-[13px] text-ink-muted">{sub}</span></span>
    </label>
  );
}

/** Two checkboxes mapped onto one format value; at least one stays ticked. */
function FormatChecks({ format, onChange }: { format: Format; onChange: (f: Format) => void }) {
  const soft = format !== "printed";
  const printed = format !== "softcopy";
  const toggle = (which: "soft" | "printed") => {
    const nextSoft = which === "soft" ? !soft : soft;
    const nextPrinted = which === "printed" ? !printed : printed;
    if (!nextSoft && !nextPrinted) return;
    onChange(nextSoft && nextPrinted ? "" : nextSoft ? "softcopy" : "printed");
  };
  return (
    <>
      <Check checked={soft} onChange={() => toggle("soft")} label="Softcopy" sub="Instant PDF download" />
      <Check checked={printed} onChange={() => toggle("printed")} label="Printed copy" sub="Delivered to your door" />
    </>
  );
}

function AudioCheck({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return <Check checked={checked} onChange={() => onChange(!checked)} label="Has an audiobook" sub="Listen on Spotify, Audible and more" />;
}

function TopicRadios({ categories, allCount, value, onChange, name }: { categories: Category[]; allCount: number; value: string; onChange: (id: string) => void; name: string }) {
  return (
    <>
      <Radio name={name} checked={value === ""} onChange={() => onChange("")} label="All books" count={allCount || undefined} />
      {categories.map((c) => (
        <Radio key={c.id} name={name} checked={value === c.id} onChange={() => onChange(c.id)} label={SHORT_LABELS[c.name] === "Giving" ? "Finances" : SHORT_LABELS[c.name] || c.name} count={c._count?.books} />
      ))}
    </>
  );
}

/* ---------- Mobile filter sheet ---------- */
function FilterSheet({ open, onClose, initial, categories, allCount, search, onApply }: {
  open: boolean; onClose: () => void; initial: Filters; categories: Category[]; allCount: number; search: string; onApply: (f: Filters) => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [count, setCount] = useState<number | null>(null);

  // Reset the draft whenever the sheet opens (state adjusted during render).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) { setDraft(initial); setCount(null); }
  }

  useEffect(() => {
    if (!open) return;
    const ctrl = new AbortController();
    fetch(`/api/books?${buildQuery({ ...draft, search, page: 1 }, 1)}`, { signal: ctrl.signal })
      .then((r) => r.json()).then((d) => setCount(d.total ?? null)).catch(() => {});
    return () => ctrl.abort();
  }, [open, draft, search]);

  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = ""; document.removeEventListener("keydown", onKey); };
  }, [open, onClose]);

  return (
    <div className={`fixed inset-0 z-[100] lg:hidden transition-opacity duration-200 ${open ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"}`} aria-hidden={!open}>
      <div className="absolute inset-0 bg-ink/50" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label="Filter and sort" className={`absolute inset-x-0 bottom-0 max-h-[88%] bg-white rounded-t-3xl flex flex-col transition-transform duration-200 ease-out ${open ? "translate-y-0" : "translate-y-full"}`}>
        <div className="flex justify-between items-center px-5 py-4 border-b border-line">
          <b className="text-[17px]">Filter and sort</b>
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 w-10 h-10 grid place-items-center text-ink"><span className="material-symbols-outlined">close</span></button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-5">
          <div>
            <h3 className={H3}>Sort by</h3>
            {SORTS.map(([v, l]) => <Radio key={v} name="m-sort" checked={draft.sort === v} onChange={() => setDraft({ ...draft, sort: v })} label={l} />)}
          </div>
          <div className="pt-5 border-t border-line">
            <h3 className={H3}>Format</h3>
            <FormatChecks format={draft.format} onChange={(format) => setDraft({ ...draft, format })} />
            <AudioCheck checked={draft.audio} onChange={(audio) => setDraft({ ...draft, audio })} />
          </div>
          <div className="pt-5 border-t border-line">
            <h3 className={H3}>Topic</h3>
            <TopicRadios name="m-topic" categories={categories} allCount={allCount} value={draft.category} onChange={(category) => setDraft({ ...draft, category })} />
          </div>
        </div>
        <div className="flex gap-2.5 px-5 pt-3.5 pb-6 border-t border-line">
          <button type="button" onClick={() => setDraft({ category: "", format: "", audio: false, sort: "newest" })} className="flex-1 h-[50px] rounded-xl border border-line bg-white font-semibold text-[15px] text-ink">Clear</button>
          <button type="button" onClick={() => onApply(draft)} className="flex-[2] h-[50px] rounded-xl bg-primary text-white font-semibold text-[15px]">
            {count === null ? "Show books" : count === 1 ? "Show 1 book" : `Show ${count} books`}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------- Page ---------- */
function Shop() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { cardProps } = useBookActions();

  const search = searchParams.get("search") || "";
  const category = searchParams.get("category") || "";
  const sort = searchParams.get("sort") || "newest";
  const fmtParam = searchParams.get("format");
  const format: Format = fmtParam === "softcopy" || fmtParam === "printed" ? fmtParam : "";
  const audio = searchParams.get("audio") === "1";
  const page = Math.max(1, parseInt(searchParams.get("page") || "1") || 1);

  // Results are tagged with the query they belong to, so a new query shows the loading state.
  const [data, setData] = useState<{ q: string; books: Book[]; total: number; pages: number } | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [searchInput, setSearchInput] = useState(search);
  const [sheetOpen, setSheetOpen] = useState(false);

  // Keep the input in sync when the URL search changes elsewhere (e.g. header search).
  const [lastSearch, setLastSearch] = useState(search);
  if (search !== lastSearch) { setLastSearch(search); setSearchInput(search); }

  const query = buildQuery({ search, category, format, audio, sort, page });
  useEffect(() => {
    const ctrl = new AbortController();
    fetch(`/api/books?${query}`, { signal: ctrl.signal })
      .then((r) => r.json())
      .then((d) => setData({ q: query, books: d.books || [], total: d.total || 0, pages: d.pages || 1 }))
      .catch((e) => { if (e.name !== "AbortError") setData({ q: query, books: [], total: 0, pages: 1 }); });
    return () => ctrl.abort();
  }, [query]);

  useEffect(() => {
    fetch("/api/categories").then((r) => r.json()).then((cats) => {
      const list = (Array.isArray(cats) ? cats : []).filter((c: Category) => (c._count?.books || 0) > 0);
      setCategories(list.sort((a: Category, b: Category) => (b._count?.books || 0) - (a._count?.books || 0)));
    }).catch(() => {});
  }, []);

  function update(updates: Record<string, string>, keepPage = false) {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(updates).forEach(([k, v]) => (v ? params.set(k, v) : params.delete(k)));
    if (params.get("sort") === "newest") params.delete("sort");
    if (!keepPage) params.delete("page");
    router.push(`/books${params.size ? `?${params}` : ""}`, { scroll: keepPage });
    if (keepPage) window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Debounce typing into the shop search.
  useEffect(() => {
    if (searchInput.trim() === search) return;
    const t = setTimeout(() => update({ search: searchInput.trim() }), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  const books = data?.q === query ? data.books : null;
  const total = data?.total ?? 0;
  const pages = data?.pages ?? 1;
  const closeSheet = () => setSheetOpen(false);

  const allCount = categories.reduce((n, c) => n + (c._count?.books || 0), 0);
  const current = categories.find((c) => c.id === category);
  const heading = current ? FULL_LABELS[current.name] || current.name : search ? `Results for “${search}”` : "All books";
  const from = total ? (page - 1) * PAGE_SIZE + 1 : 0;
  const to = Math.min(page * PAGE_SIZE, total);
  const filtered = !!(category || format || audio || search);
  const activeCount = (category ? 1 : 0) + (format ? 1 : 0) + (audio ? 1 : 0) + (sort !== "newest" ? 1 : 0);

  const pageNums = (() => {
    const start = Math.max(1, Math.min(page - 2, pages - 4));
    return Array.from({ length: Math.min(5, pages) }, (_, i) => start + i);
  })();

  return (
    <main className="bg-page text-ink">
      <section className="max-w-[1240px] mx-auto px-4 lg:px-8 pt-6 lg:pt-10 pb-16 lg:pb-24">
        <nav aria-label="Breadcrumb" className="hidden lg:flex items-center gap-2 text-[13.5px] text-ink-muted">
          <Link href="/" className="text-primary hover:text-[#25168a]">Home</Link>
          <span className="material-symbols-outlined text-[16px] text-[#8a86a3]">chevron_right</span>
          {current || search ? <Link href="/books" className="text-primary hover:text-[#25168a]">Shop</Link> : <span>Shop</span>}
          {(current || search) && <><span className="material-symbols-outlined text-[16px] text-[#8a86a3]">chevron_right</span><span>{current ? SHORT_LABELS[current.name] || current.name : "Search"}</span></>}
        </nav>

        <div className="flex flex-col lg:flex-row lg:justify-between lg:items-end gap-6 lg:mt-3.5 lg:mb-9">
          <div>
            <h1 className="font-display font-extrabold text-[34px] lg:text-[48px] leading-[1.05] tracking-[-0.02em]">{heading}</h1>
            <p className="mt-2 lg:mt-2.5 text-[14.5px] lg:text-[16.5px] text-ink-muted">
              {filtered ? (books === null ? "Loading…" : `${total} ${total === 1 ? "book" : "books"}${format ? ` in ${format === "softcopy" ? "softcopy" : "print"}` : ""}${audio ? " with an audiobook" : ""}.`) : `${allCount || "All"} titles by Dr. Isaiah Macwealth, in softcopy and print.`}
            </p>
          </div>
          <label className="hidden lg:flex w-[360px] items-center gap-2.5 h-12 px-4 rounded-xl border border-line bg-white text-ink-muted focus-within:border-primary focus-within:ring-[3px] focus-within:ring-tint transition-shadow">
            <span className="material-symbols-outlined text-[20px]">search</span>
            <input type="search" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Search the shop" aria-label="Search the shop" className="flex-1 min-w-0 bg-transparent border-0 outline-none text-[15px] text-ink placeholder:text-[#8a86a3]" />
          </label>
        </div>

        {/* Mobile: topic tabs + filter button */}
        <div className="lg:hidden flex gap-[22px] overflow-x-auto no-scrollbar border-b border-line -mx-4 px-4 mt-[18px]" role="tablist" aria-label="Topics">
          {[{ id: "", name: "All books" }, ...categories.slice(0, 6)].map((c) => {
            const on = category === c.id;
            return (
              <button key={c.id || "all"} role="tab" aria-selected={on} onClick={() => update({ category: c.id })}
                className={`shrink-0 py-3 text-[14.5px] ${on ? "font-semibold text-ink border-b-2 border-primary -mb-px" : "font-medium text-ink-muted"}`}>
                {c.id ? SHORT_LABELS[c.name] || c.name : c.name}
              </button>
            );
          })}
        </div>
        <div className="lg:hidden flex justify-between items-center mt-3.5 mb-5">
          <span className="text-[13.5px] text-ink-muted">{books === null ? "Loading…" : `${total} ${total === 1 ? "book" : "books"}`}</span>
          <button type="button" onClick={() => setSheetOpen(true)} className="h-10 px-3.5 rounded-xl border border-line bg-white text-sm font-semibold text-ink inline-flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px]">tune</span>Filter and sort{activeCount > 0 && <span className="text-primary">({activeCount})</span>}
          </button>
        </div>

        <div className="lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-12 lg:items-start">
          <aside className="hidden lg:flex flex-col gap-7 sticky top-24">
            <div>
              <h3 className={H3}>Topic</h3>
              <TopicRadios name="topic" categories={categories} allCount={allCount} value={category} onChange={(id) => update({ category: id })} />
            </div>
            <div className="pt-6 border-t border-line">
              <h3 className={H3}>Format</h3>
              <FormatChecks format={format} onChange={(f) => update({ format: f })} />
              <AudioCheck checked={audio} onChange={(v) => update({ audio: v ? "1" : "" })} />
            </div>
          </aside>

          <div>
            <div className="hidden lg:flex justify-between items-center pb-5 mb-7 border-b border-line">
              <span className="text-[14.5px] text-ink-muted">{books === null ? "Loading…" : total ? <>Showing <b className="text-ink">{from}–{to}</b> of {total}</> : "No books"}</span>
              <label className="relative inline-flex items-center h-11 pl-3.5 pr-2 rounded-xl border border-line bg-white text-sm font-medium text-ink focus-within:border-primary">
                <span className="text-ink-muted mr-1.5">Sort:</span>
                <select value={sort} onChange={(e) => update({ sort: e.target.value })} aria-label="Sort books" className="appearance-none bg-transparent outline-none pr-7 cursor-pointer">
                  {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
                <span className="material-symbols-outlined text-[20px] absolute right-2 pointer-events-none">expand_more</span>
              </label>
            </div>

            {books === null ? (
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-x-3.5 gap-y-7 lg:gap-x-6 lg:gap-y-10">
                {Array.from({ length: 8 }).map((_, i) => <CardSkeleton key={i} />)}
              </div>
            ) : books.length === 0 ? (
              <div className="py-16 lg:py-24 flex flex-col items-center text-center gap-3">
                <span className="w-14 h-14 rounded-2xl bg-tint text-primary grid place-items-center"><span className="material-symbols-outlined text-[28px]">search_off</span></span>
                <h2 className="font-display font-bold text-2xl">No books match</h2>
                <p className="text-ink-muted max-w-[40ch]">Try another topic, a different search, or both formats.</p>
                <button type="button" onClick={() => { setSearchInput(""); router.push("/books"); }} className="mt-2 h-12 px-5 rounded-xl bg-primary text-white font-semibold hover:bg-[#25168a]">Clear filters</button>
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-x-3.5 gap-y-7 lg:gap-x-6 lg:gap-y-10">
                {books.map((b) => <BookCard key={b.id} {...cardProps(b)} />)}
              </div>
            )}

            {books !== null && pages > 1 && (
              <nav aria-label="Pages" className="mt-12 lg:mt-14 flex justify-center items-center gap-2">
                <button type="button" disabled={page <= 1} onClick={() => update({ page: String(page - 1) }, true)} className="h-11 px-3 rounded-xl border border-line bg-white text-[14.5px] font-semibold text-ink inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed hover:border-primary">
                  <span className="material-symbols-outlined text-[20px]">chevron_left</span><span className="hidden sm:inline">Previous</span>
                </button>
                <span className="sm:hidden px-3 text-sm text-ink-muted">Page {page} of {pages}</span>
                {pageNums.map((p) => (
                  <button key={p} type="button" onClick={() => update({ page: String(p) }, true)} aria-current={p === page ? "page" : undefined}
                    className={`hidden sm:inline-flex w-11 h-11 rounded-xl items-center justify-center text-[14.5px] font-semibold ${p === page ? "bg-primary text-white" : "border border-line bg-white text-ink hover:border-primary"}`}>{p}</button>
                ))}
                <button type="button" disabled={page >= pages} onClick={() => update({ page: String(page + 1) }, true)} className="h-11 px-3 rounded-xl border border-line bg-white text-[14.5px] font-semibold text-ink inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed hover:border-primary">
                  <span className="hidden sm:inline">Next</span><span className="material-symbols-outlined text-[20px]">chevron_right</span>
                </button>
              </nav>
            )}
          </div>
        </div>
      </section>

      <FilterSheet
        open={sheetOpen}
        onClose={closeSheet}
        initial={{ category, format, audio, sort }}
        categories={categories}
        allCount={allCount}
        search={search}
        onApply={(f) => { setSheetOpen(false); update({ category: f.category, format: f.format, audio: f.audio ? "1" : "", sort: f.sort }); }}
      />
    </main>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<main className="bg-page min-h-screen" />}>
      <Shop />
    </Suspense>
  );
}
