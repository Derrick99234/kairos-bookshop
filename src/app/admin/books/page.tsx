"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import HomepagePicks from "@/components/admin/HomepagePicks";
import { api, btnPrimary, btnSecondary, btnSm, card, Cover, Empty, Icon, input, naira, Notice, PageHeader, Pager, plural, SearchBox, shortDate, Spinner, Status, Switch, Tabs, useToast } from "@/components/admin/ui";

type Tab = "all" | "attention" | "live" | "hidden";
interface Book {
  id: string; title: string; slug: string; imageUrl: string; published: boolean; featured: boolean; createdAt: string;
  category: { id: string; name: string } | null;
  variants: { format: string; price: number; comparePrice: number; stock: number; hasFile: boolean }[];
  _count: { audioLinks: number; orderItems: number };
}
interface Resp { books: Book[]; total: number; page: number; pages: number; counts: Record<Tab, number> }

const readiness = (b: Book) => (b.variants.some((v) => v.format === "SOFTCOPY" && !v.hasFile) ? "missing" : "ready");

export default function BooksPage() {
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>((params.get("tab") as Tab) || "all");
  const [search, setSearch] = useState(params.get("search") || "");
  const [category, setCategory] = useState("");
  const [format, setFormat] = useState(params.get("format") || "");
  const [sort, setSort] = useState(params.get("sort") || "newest");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Resp | null>(null);
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  const [reload, setReload] = useState(0);

  useEffect(() => { api<{ id: string; name: string }[]>("/api/admin/categories").then(setCategories).catch(() => {}); }, []);

  const query = new URLSearchParams({ tab, sort, page: String(page), ...(search.trim() && { search: search.trim() }), ...(category && { category }), ...(format && { format }) }).toString();
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => api<Resp>(`/api/admin/books?${query}`).then((d) => live && setData(d)).catch((e) => toast(e.message, "error")), search ? 250 : 0);
    return () => { live = false; clearTimeout(t); };
  }, [query, search, reload, toast]);

  const pickTab = (t: Tab) => { setTab(t); setPage(1); router.replace(`/admin/books?tab=${t}`, { scroll: false }); };

  async function setLive(b: Book, published: boolean) {
    setData((d) => d && { ...d, books: d.books.map((x) => (x.id === b.id ? { ...x, published } : x)) });
    try {
      await api(`/api/admin/books/${b.slug}`, { method: "PUT", json: { published } });
      toast(published ? `“${b.title}” is on the store.` : `“${b.title}” is hidden from the store.`);
      setReload((n) => n + 1);
    } catch (e) {
      setData((d) => d && { ...d, books: d.books.map((x) => (x.id === b.id ? { ...x, published: !published } : x)) });
      toast((e as Error).message, "error");
    }
  }

  const counts = data?.counts;
  const ready = counts ? counts.live - counts.attention : 0;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Books"
        description={counts ? `${plural(counts.all, "book")}. ${ready.toLocaleString()} on the store and ready to sell${counts.attention ? `, ${counts.attention} need a PDF` : ""}${counts.hidden ? `, ${counts.hidden} hidden` : ""}.` : "Your catalogue."}
        actions={<Link href="/admin/books/new" className={btnPrimary}><Icon name="add" />Add a book</Link>}
      />

      <HomepagePicks />

      {counts && counts.attention > 0 && tab !== "attention" && (
        <Notice tone="red" icon="picture_as_pdf" title={`${plural(counts.attention, "book")} ${counts.attention === 1 ? "is" : "are"} on sale without a PDF`}
          action={<button type="button" className={btnSecondary} onClick={() => pickTab("attention")}>Show {counts.attention === 1 ? "it" : "them"}</button>}>
          Anyone who buys these softcopies gets nothing to download. Upload each PDF, or hide the book until you have it.
        </Notice>
      )}

      <Tabs label="Book groups" value={tab} onChange={pickTab} tabs={[
        { id: "all", label: "All books", count: counts?.all },
        { id: "attention", label: "Needs a PDF", count: counts?.attention, urgent: true },
        { id: "live", label: "On the store", count: counts?.live },
        { id: "hidden", label: "Hidden", count: counts?.hidden },
      ]} />

      <div className="flex flex-wrap gap-2.5">
        <SearchBox value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search by title" className="flex-[1_1_260px]" />
        <select aria-label="Category" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }} className={`${input} !w-auto max-w-[220px]`}>
          <option value="">All categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select aria-label="Format" value={format} onChange={(e) => { setFormat(e.target.value); setPage(1); }} className={`${input} !w-auto`}>
          <option value="">All formats</option><option value="soft">Softcopy</option><option value="printed">Printed copy</option><option value="audio">Has audiobook</option>
        </select>
        <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)} className={`${input} !w-auto`}>
          <option value="newest">Newest first</option><option value="best">Best selling</option><option value="title">Title A–Z</option>
        </select>
      </div>

      <div className={`${card} overflow-hidden`}>
        {!data ? <Spinner /> : data.books.length === 0 ? (
          <Empty icon={tab === "attention" ? "task_alt" : "menu_book"} title={tab === "attention" ? "Every book on the store has its PDF" : tab === "hidden" ? "No hidden books" : "No books match"}>
            {tab === "hidden" ? "Books you hide stay here until you put them back on the store." : tab === "attention" ? "Nice. Nothing to fix." : "Try another search or filter."}
          </Empty>
        ) : (
          <>
            <ul>
              {data.books.map((b) => {
                const soft = b.variants.find((v) => v.format === "SOFTCOPY");
                const printed = b.variants.find((v) => v.format === "HARDCOPY");
                const r = readiness(b);
                return (
                  <li key={b.id} className="grid grid-cols-[1fr_auto] md:grid-cols-[minmax(0,2.2fr)_minmax(0,1.1fr)_minmax(0,1.5fr)_130px_150px_auto] items-center gap-x-4 gap-y-2 px-4 py-3 border-b border-[#efedf6] last:border-0">
                    <Link href={`/admin/books/${b.slug}`} className="flex items-center gap-3.5 min-w-0 group">
                      <Cover src={b.imageUrl} />
                      <span className="min-w-0">
                        <span className="block font-semibold leading-snug capitalize group-hover:text-primary">{b.title.toLowerCase()}</span>
                        <span className="block text-[12.5px] text-ink-muted mt-0.5">Added {shortDate(b.createdAt)}{b.featured && <span className="text-[#9a5b00]"> · on the homepage</span>}</span>
                      </span>
                    </Link>
                    <span className="hidden md:block text-sm text-[#3d3a55] truncate">{b.category?.name}</span>
                    <span className="hidden md:block text-[13.5px]">
                      <span className="block">{soft ? <>Softcopy {naira(soft.price)}{soft.comparePrice > soft.price && <span className="text-ink-muted"> (was {naira(soft.comparePrice)})</span>}</> : "No softcopy"}</span>
                      <span className="block text-ink-muted mt-0.5">{printed ? `Printed ${naira(printed.price)} · ${printed.stock} in stock` : b._count.audioLinks ? `Audiobook on ${b._count.audioLinks} ${b._count.audioLinks === 1 ? "app" : "apps"}` : "No printed copy"}</span>
                    </span>
                    <span className="hidden md:block">{r === "ready" ? <Status tone="green" icon="check_circle">Ready</Status> : <Status tone="red" icon="error">Missing PDF</Status>}</span>
                    <span className="hidden md:flex items-center gap-2.5">
                      <Switch checked={b.published} onChange={(v) => setLive(b, v)} label={`Show “${b.title}” on the store`} />
                      <span className="text-[13.5px] text-[#3d3a55]">{b.published ? "On the store" : "Hidden"}</span>
                    </span>
                    <Link href={`/admin/books/${b.slug}`} className={`${btnSecondary} ${btnSm}`}>{r === "missing" ? "Add PDF" : "Edit"}</Link>
                    <span className="md:hidden col-span-2 flex flex-wrap items-center gap-x-4 gap-y-1 pl-[54px] text-[13px]">
                      {r === "ready" ? <Status tone="green" icon="check_circle" className="!text-[13px]">Ready</Status> : <Status tone="red" icon="error" className="!text-[13px]">Missing PDF</Status>}
                      <span className="text-ink-muted">{soft ? naira(soft.price) : printed ? naira(printed.price) : ""}</span>
                      <span className="flex items-center gap-2 ml-auto"><Switch checked={b.published} onChange={(v) => setLive(b, v)} label={`Show “${b.title}” on the store`} />{b.published ? "Live" : "Hidden"}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
            <Pager page={data.page} pages={data.pages} total={data.total} shown={data.books.length} noun="books" onPage={setPage} />
          </>
        )}
      </div>
    </div>
  );
}
