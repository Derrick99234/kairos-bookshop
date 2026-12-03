"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { decodeText, postDate, readMins, type BlogPost } from "@/lib/blog";
import PostCard, { PostImage } from "@/components/PostCard";

const PAGE = 9;

function Newsletter() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!email) return;
    setState("sending");
    try {
      const res = await fetch("/api/newsletter", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
      setState(res.ok ? "done" : "error");
      if (res.ok) setEmail("");
    } catch { setState("error"); }
  }
  return (
    <section className="relative overflow-hidden bg-ink-deep text-white rounded-3xl lg:rounded-[28px] px-6 py-8 lg:px-14 lg:py-12 grid lg:grid-cols-[minmax(0,1fr)_440px] gap-6 lg:gap-10 items-center">
      <div aria-hidden="true" className="absolute inset-0 pointer-events-none" style={{ background: "radial-gradient(420px 300px at 100% 0%, rgba(219,50,51,0.3), transparent 60%)" }} />
      <div className="relative">
        <h2 className="font-display font-bold text-[26px] lg:text-[30px] leading-tight">Get new teachings by email</h2>
        <p className="mt-2.5 text-[15.5px] lg:text-base text-lilac">One email when something new is published. Unsubscribe any time.</p>
      </div>
      {state === "done" ? (
        <p role="status" className="relative flex items-center gap-2.5 bg-white/10 rounded-2xl px-4 py-4"><span className="material-symbols-outlined">check_circle</span>You&apos;re subscribed. Thank you.</p>
      ) : (
        <form onSubmit={submit} className="relative flex flex-col gap-2">
          <div className="flex gap-2 bg-white rounded-2xl p-1.5">
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" aria-label="Email address" className="flex-1 min-w-0 px-3 bg-transparent outline-none text-[15px] text-ink placeholder:text-[#8a86a3]" />
            <button type="submit" disabled={state === "sending"} className="h-12 px-5 rounded-xl bg-secondary text-white font-semibold hover:brightness-110 disabled:opacity-60">{state === "sending" ? "…" : "Subscribe"}</button>
          </div>
          {state === "error" && <p className="text-sm text-[#ffb3ad]">We couldn&apos;t subscribe you. Please try again.</p>}
        </form>
      )}
    </section>
  );
}

export default function BlogPage() {
  const [posts, setPosts] = useState<BlogPost[] | null>(null);
  const [cat, setCat] = useState("all");
  const [shown, setShown] = useState(PAGE);

  useEffect(() => {
    fetch("/api/blog").then((r) => r.json()).then((d) => setPosts(Array.isArray(d) ? d : [])).catch(() => setPosts([]));
  }, []);

  const counts = new Map<string, number>();
  posts?.forEach((p) => { const c = decodeText(p.category) || "General"; counts.set(c, (counts.get(c) || 0) + 1); });
  const cats = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([c]) => c);
  const filtered = (posts || []).filter((p) => cat === "all" || (decodeText(p.category) || "General") === cat);
  const featured = cat === "all" ? filtered[0] : undefined;
  const rest = featured ? filtered.slice(1) : filtered;

  return (
    <main className="bg-page text-ink">
      <div className="max-w-[1240px] mx-auto px-4 lg:px-8 pt-6 lg:pt-10 pb-14 lg:pb-24 flex flex-col gap-6 lg:gap-10">
        <div>
          <h1 className="font-display font-extrabold text-[30px] lg:text-[48px] leading-[1.05] tracking-[-0.02em]">The Kairos blog</h1>
          <p className="mt-2.5 lg:mt-3 text-[15px] lg:text-[17px] text-ink-muted max-w-[60ch]">Teachings, book reviews and reflections from Dr. Isaiah Macwealth and the Gospel Pillars team.</p>
        </div>

        {cats.length > 1 && (
          <div role="tablist" aria-label="Categories" className="flex gap-[22px] lg:gap-7 overflow-x-auto no-scrollbar border-b border-line -mx-4 px-4 lg:mx-0 lg:px-0">
            {["all", ...cats].map((c) => (
              <button key={c} role="tab" aria-selected={cat === c} onClick={() => { setCat(c); setShown(PAGE); }}
                className={`shrink-0 py-3 text-[14.5px] ${cat === c ? "font-semibold text-ink border-b-2 border-primary -mb-px" : "font-medium text-ink-muted hover:text-ink"}`}>
                {c === "all" ? "All posts" : c}
              </button>
            ))}
          </div>
        )}

        {posts === null ? (
          <div className="flex flex-col gap-10 animate-pulse">
            <div className="grid lg:grid-cols-[1.25fr_1fr] gap-6 lg:gap-10"><div className="aspect-[3/2] rounded-3xl bg-tint-2" /><div className="flex flex-col gap-3 justify-center"><div className="h-4 w-32 rounded bg-tint-2" /><div className="h-10 rounded bg-tint-2" /><div className="h-20 rounded bg-tint-2" /></div></div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-7">{[0, 1, 2].map((i) => <div key={i} className="aspect-[3/2] rounded-2xl bg-tint-2" />)}</div>
          </div>
        ) : filtered.length === 0 ? (
          <p className="py-16 text-center text-ink-muted">No posts here yet. Check back soon.</p>
        ) : (
          <>
            {featured && (
              <Link href={`/blog/${featured.slug}`} className="group grid lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] gap-5 lg:gap-10 items-center">
                <div className="overflow-hidden rounded-[20px] lg:rounded-3xl"><PostImage post={featured} className="aspect-[3/2] transition-transform duration-500 group-hover:scale-[1.02]" /></div>
                <div className="flex flex-col gap-3 lg:gap-3.5">
                  <span className="text-[12.5px] font-semibold tracking-[0.06em] uppercase text-secondary">Latest · {decodeText(featured.category)}</span>
                  <b className="font-display text-[26px] lg:text-[34px] leading-[1.1] font-extrabold tracking-[-0.02em] group-hover:text-primary transition-colors">{decodeText(featured.title)}</b>
                  <p className="text-[15px] lg:text-base leading-relaxed text-ink-muted line-clamp-4">{decodeText(featured.excerpt)}</p>
                  <span className="text-sm text-ink-muted">{postDate(featured.createdAt)} · {readMins(featured)} min read</span>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-primary">Read article<span className="material-symbols-outlined text-[20px] transition-transform group-hover:translate-x-1">arrow_forward</span></span>
                </div>
              </Link>
            )}
            {rest.length > 0 && (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-7 gap-y-10 lg:gap-y-11">
                {rest.slice(0, shown).map((p) => <PostCard key={p.id} post={p} />)}
              </div>
            )}
            {rest.length > shown && (
              <div className="flex justify-center">
                <button type="button" onClick={() => setShown((n) => n + PAGE)} className="h-[50px] w-full sm:w-auto px-6 rounded-xl border border-line bg-white font-semibold hover:border-primary/50">Load more posts</button>
              </div>
            )}
          </>
        )}

        <Newsletter />
      </div>
    </main>
  );
}
