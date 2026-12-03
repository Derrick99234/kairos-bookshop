"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BLOG_CATEGORIES, decodeEntities } from "@/components/admin/text";
import { api, btnPrimary, btnSecondary, btnSm, card, Empty, Icon, input, PageHeader, Pager, SearchBox, shortDate, Spinner, Status, Tabs, useToast } from "@/components/admin/ui";

type Tab = "all" | "live" | "drafts";
interface Post { id: string; title: string; slug: string; excerpt: string; category: string; imageUrl: string; published: boolean; createdAt: string; updatedAt: string }
interface Resp { posts: Post[]; total: number; page: number; pages: number; counts: { all: number; live: number; drafts: number } }

export default function BlogPage() {
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("all");
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Resp | null>(null);

  const query = new URLSearchParams({ page: String(page), ...(tab !== "all" && { published: String(tab === "live") }), ...(q.trim() && { q: q.trim() }), ...(category && { category }) }).toString();
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => api<Resp>(`/api/admin/blog?${query}`).then((d) => live && setData(d)).catch((e) => toast(e.message, "error")), q ? 250 : 0);
    return () => { live = false; clearTimeout(t); };
  }, [query, q, toast]);

  const c = data?.counts;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Blog"
        description={c ? `${c.all} posts. The newest 3 published posts show on the homepage.` : "Posts on the website."}
        actions={<Link href="/admin/blog/new" className={btnPrimary}><Icon name="edit" />Write a post</Link>}
      />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Tabs label="Post groups" value={tab} onChange={(t) => { setTab(t); setPage(1); }} tabs={[
          { id: "all", label: "All", count: c?.all }, { id: "live", label: "Published", count: c?.live }, { id: "drafts", label: "Drafts", count: c?.drafts },
        ]} />
        <div className="flex flex-wrap gap-2.5">
          <SearchBox value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search posts" className="w-full sm:w-[260px]" />
          <select aria-label="Category" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }} className={`${input} !w-auto`}>
            <option value="">All categories</option>{BLOG_CATEGORIES.map((x) => <option key={x}>{x}</option>)}
          </select>
        </div>
      </div>

      <div className={`${card} overflow-hidden`}>
        {!data ? <Spinner /> : data.posts.length === 0 ? <Empty icon="edit_note" title={tab === "drafts" ? "No drafts" : "No posts match"} /> : (
          <>
            <ul>
              {data.posts.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-4 px-4 sm:px-5 py-4 border-b border-[#efedf6]">
                  {p.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.imageUrl} alt="" className="w-[88px] h-[62px] rounded-[10px] object-cover shrink-0 bg-tint-2" />
                  ) : (
                    <span aria-hidden="true" className={`w-[88px] h-[62px] rounded-[10px] grid place-items-center shrink-0 ${p.published ? "bg-tint text-primary" : "bg-[#fff3df] text-[#9a5b00]"}`}><Icon name={p.published ? "article" : "edit_note"} className="!text-[26px]" /></span>
                  )}
                  <div className="flex-[1_1_320px] min-w-0">
                    <Link href={`/admin/blog/${p.id}`} className="text-[15.5px] font-semibold leading-snug hover:text-primary">{decodeEntities(p.title)}</Link>
                    {p.excerpt && <p className="mt-1 text-[13.5px] text-ink-muted truncate">{decodeEntities(p.excerpt)}</p>}
                    <p className="mt-1.5 text-[12.5px] text-ink-muted">{p.category} · {p.published ? shortDate(p.createdAt) : `Last edited ${shortDate(p.updatedAt)}`}</p>
                  </div>
                  <Status tone={p.published ? "green" : "amber"} icon={p.published ? "public" : "edit"} className="w-[110px]">{p.published ? "Published" : "Draft"}</Status>
                  <span className="flex gap-1.5">
                    <Link href={`/admin/blog/${p.id}`} className={`${btnSecondary} ${btnSm}`}>Edit</Link>
                    {p.published && <a href={`/blog/${p.slug}`} target="_blank" rel="noopener" className={`${btnSecondary} ${btnSm}`} aria-label={`View “${p.title}” on the website`}><Icon name="open_in_new" className="!text-[18px]" /></a>}
                  </span>
                </li>
              ))}
            </ul>
            <Pager page={data.page} pages={data.pages} total={data.total} shown={data.posts.length} noun="posts" onPage={setPage} />
          </>
        )}
      </div>
    </div>
  );
}
