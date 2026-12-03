"use client";

import { useEffect, useRef, useState } from "react";
import { api, btnPrimary, btnSecondary, btnSm, card, Cover, Icon, input, naira, useToast } from "./ui";

interface Pick { id: string; title: string; slug: string; imageUrl: string; published: boolean; ready: boolean; price: number; category: { name: string } }
interface Found { id: string; title: string; imageUrl: string; published: boolean; category: { name: string }; variants: { price: number }[] }

/**
 * The books shown under "Start with these" on the homepage: up to 4, in order.
 * Add from search, remove, or move left/right. Saves straight away.
 */
export default function HomepagePicks() {
  const toast = useToast();
  const [picks, setPicks] = useState<Pick[] | null>(null);
  const [max, setMax] = useState(4);
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Found[]>([]);
  const [saving, setSaving] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api<{ books: Pick[]; max: number }>("/api/admin/featured").then((d) => { setPicks(d.books); setMax(d.max); }).catch(() => setPicks([]));
  }, []);

  useEffect(() => {
    if (!adding) return;
    searchRef.current?.focus();
    const t = setTimeout(() => {
      api<{ books: Found[] }>(`/api/admin/books?tab=live&limit=8&search=${encodeURIComponent(q.trim())}`).then((d) => setResults(d.books)).catch(() => setResults([]));
    }, 200);
    return () => clearTimeout(t);
  }, [q, adding]);

  async function save(ids: string[], message: string) {
    setSaving(true);
    try {
      const d = await api<{ books: Pick[] }>("/api/admin/featured", { method: "PUT", json: { bookIds: ids } });
      setPicks(d.books);
      toast(message);
    } catch (e) { toast((e as Error).message, "error"); }
    setSaving(false);
  }

  if (!picks) return null;
  const ids = picks.map((p) => p.id);
  const move = (i: number, by: number) => {
    const next = [...ids];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    save(next, "Homepage order updated");
  };

  return (
    <section id="homepage" aria-labelledby="hp" className={`${card} p-5 sm:p-6 scroll-mt-24`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="hp" className="text-[17px] font-bold flex items-center gap-2"><Icon name="star" fill className="text-[#f0b44c]" />Homepage picks</h2>
          <p className="mt-1 text-[13.5px] text-ink-muted">The {max} books under “Start with these” on the homepage, in this order. Changes show on the site straight away.</p>
        </div>
        <a href="/" target="_blank" rel="noopener" className={`${btnSecondary} ${btnSm}`}><Icon name="open_in_new" className="!text-[18px]" />See homepage</a>
      </div>

      <ol className="mt-5 grid grid-cols-2 md:grid-cols-4 gap-3">
        {Array.from({ length: max }, (_, i) => picks[i]).map((p, i) => (
          <li key={p?.id ?? `empty-${i}`} className={`relative flex flex-col rounded-xl border ${p ? "border-line bg-white" : "border-dashed border-[#c9c4ff] bg-page"} p-3 min-h-[230px]`}>
            <span className="absolute top-2 left-2.5 text-[12px] font-bold text-ink-muted">{i + 1}</span>
            {p ? (
              <>
                <div className="flex justify-center pt-3 pb-3"><Cover src={p.imageUrl} className="w-[78px] h-[110px]" /></div>
                <p className="text-[13.5px] font-semibold leading-snug capitalize line-clamp-2">{p.title.toLowerCase()}</p>
                <p className="text-[12.5px] text-ink-muted mt-0.5">{p.category.name} · from {naira(p.price)}</p>
                {!p.ready && <p className="text-[12px] font-semibold text-secondary mt-1">Missing PDF</p>}
                <div className="mt-auto pt-2.5 flex items-center gap-1">
                  <button type="button" aria-label={`Move ${p.title} left`} disabled={i === 0 || saving} onClick={() => move(i, -1)} className="w-8 h-8 rounded-lg grid place-items-center text-ink-muted hover:bg-tint-2 disabled:opacity-30"><Icon name="chevron_left" /></button>
                  <button type="button" aria-label={`Move ${p.title} right`} disabled={i === picks.length - 1 || saving} onClick={() => move(i, 1)} className="w-8 h-8 rounded-lg grid place-items-center text-ink-muted hover:bg-tint-2 disabled:opacity-30"><Icon name="chevron_right" /></button>
                  <button type="button" disabled={saving} onClick={() => save(ids.filter((x) => x !== p.id), "Removed from the homepage")} className="ml-auto text-[12.5px] font-semibold text-secondary hover:underline">Remove</button>
                </div>
              </>
            ) : (
              <button type="button" onClick={() => setAdding(true)} className="flex-1 flex flex-col items-center justify-center gap-1.5 text-[13.5px] font-semibold text-primary">
                <Icon name="add_circle" />Add a book
              </button>
            )}
          </li>
        ))}
      </ol>

      {adding && (
        <div className="mt-4 p-4 rounded-xl bg-page border border-line">
          <div className="flex gap-2.5">
            <label className="relative flex-1">
              <span className="sr-only">Find a book to add</span>
              <Icon name="search" className="absolute left-3 top-[11px] text-[#6e6a88] !text-[20px]" />
              <input ref={searchRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a book on the store" className={`${input} pl-10`} />
            </label>
            <button type="button" className={btnSecondary} onClick={() => { setAdding(false); setQ(""); }}>Done</button>
          </div>
          <ul className="mt-3 flex flex-col">
            {results.filter((r) => !ids.includes(r.id)).map((r) => (
              <li key={r.id} className="flex items-center gap-3 py-2 border-b border-[#efedf6] last:border-0">
                <Cover src={r.imageUrl} className="w-8 h-11" />
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-semibold capitalize truncate">{r.title.toLowerCase()}</span>
                  <span className="block text-[12.5px] text-ink-muted">{r.category?.name}</span>
                </span>
                <button type="button" disabled={saving || picks.length >= max} onClick={() => save([...ids, r.id], "Added to the homepage")} className={`${btnPrimary} ${btnSm}`}>Add</button>
              </li>
            ))}
            {picks.length >= max && <li className="pt-2 text-[13px] text-ink-muted">All {max} spots are taken. Remove a book to add another.</li>}
          </ul>
        </div>
      )}
    </section>
  );
}
