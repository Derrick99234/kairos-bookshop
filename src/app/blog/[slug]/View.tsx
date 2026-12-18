"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import PostCard from "@/components/PostCard";
import { decodeText, postDate, readMins, sanitizeHtml, withoutLeadImage, type BlogPost } from "@/lib/blog";
import { usePathParam } from "@/lib/usePathParam";

function ShareButtons({ title }: { title: string }) {
  const [copied, setCopied] = useState(false);
  const url = typeof window !== "undefined" ? window.location.href : "";
  const enc = encodeURIComponent;
  const btn = "w-[42px] h-[42px] rounded-full border border-line bg-white grid place-items-center text-ink hover:border-primary hover:text-primary transition-colors";
  return (
    <div className="flex gap-2">
      <a href={`https://wa.me/?text=${enc(`${title} ${url}`)}`} target="_blank" rel="noopener noreferrer" aria-label="Share on WhatsApp" className={btn}><span className="material-symbols-outlined text-[19px]">chat</span></a>
      <a href={`https://www.facebook.com/sharer/sharer.php?u=${enc(url)}`} target="_blank" rel="noopener noreferrer" aria-label="Share on Facebook" className={btn}><span className="material-symbols-outlined text-[19px]">thumb_up</span></a>
      <button type="button" aria-label={copied ? "Link copied" : "Copy link"} className={btn}
        onClick={() => { navigator.clipboard?.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }).catch(() => {}); }}>
        <span className="material-symbols-outlined text-[19px]">{copied ? "check" : "link"}</span>
      </button>
    </div>
  );
}

export default function BlogPostPage() {
  const params = { slug: usePathParam(1) };
  const router = useRouter();
  const [post, setPost] = useState<BlogPost | null>(null);
  const [more, setMore] = useState<BlogPost[]>([]);

  useEffect(() => {
    if (!params?.slug) return;
    fetch(`/api/blog/${params.slug}`).then((r) => (r.ok ? r.json() : Promise.reject())).then(setPost).catch(() => router.push("/blog"));
    fetch("/api/blog").then((r) => r.json()).then((d: BlogPost[]) => {
      if (!Array.isArray(d)) return;
      const others = d.filter((p) => p.slug !== params.slug);
      // Prefer posts with images, then most recent.
      setMore([...others.filter((p) => p.imageUrl), ...others.filter((p) => !p.imageUrl)].slice(0, 3));
    }).catch(() => {});
  }, [params?.slug, router]);

  if (!post) {
    return (
      <main className="bg-page">
        <div className="max-w-[760px] mx-auto px-4 lg:px-8 pt-8 lg:pt-12 pb-24 animate-pulse flex flex-col gap-4">
          <div className="h-4 w-28 rounded bg-tint-2" /><div className="h-12 rounded bg-tint-2" /><div className="h-12 w-2/3 rounded bg-tint-2" /><div className="aspect-video rounded-3xl bg-tint-2 mt-4" />
        </div>
      </main>
    );
  }

  const title = decodeText(post.title);
  const category = decodeText(post.category);
  const html = sanitizeHtml(post.imageUrl ? withoutLeadImage(post.content) : post.content);

  return (
    <main className="bg-page text-ink">
      <article>
        <header className="max-w-[760px] mx-auto px-4 lg:px-8 pt-5 lg:pt-10 flex flex-col gap-3 lg:gap-[18px]">
          <nav aria-label="Breadcrumb" className="hidden lg:flex items-center gap-2 text-[13.5px] text-ink-muted">
            <Link href="/blog" className="text-primary">Blog</Link><span className="material-symbols-outlined text-[16px] text-[#8a86a3]">chevron_right</span><span>{category}</span>
          </nav>
          <span className="text-[12.5px] lg:text-[13px] font-semibold tracking-[0.06em] uppercase text-secondary">{category}</span>
          <h1 className="font-display font-extrabold text-[30px] lg:text-[48px] leading-[1.06] tracking-[-0.02em]">{title}</h1>
          <div className="flex flex-wrap justify-between items-center gap-4 py-3 lg:py-[18px] lg:border-y border-line">
            <div className="flex items-center gap-3">
              <span className="w-11 h-11 rounded-full bg-ink-deep text-white font-bold grid place-items-center shrink-0">{(post.author || "K").charAt(0)}</span>
              <div><b className="block text-[15px]">{post.author || "Kairos Bookshop"}</b><span className="text-[13.5px] text-ink-muted">{postDate(post.createdAt)} · {readMins(post)} min read</span></div>
            </div>
            <div className="hidden lg:block"><ShareButtons title={title} /></div>
          </div>
        </header>

        {post.imageUrl && (
          <div className="max-w-[1040px] mx-auto px-4 lg:px-8 pt-4 lg:pt-8">
            <img src={post.imageUrl} alt="" className="w-full aspect-[3/2] lg:aspect-video object-cover rounded-[18px] lg:rounded-3xl" />
          </div>
        )}

        <div className="max-w-[760px] mx-auto px-4 lg:px-8 pt-7 lg:pt-11">
          <div className="blog-content article" dangerouslySetInnerHTML={{ __html: html }} />

          <div className="lg:hidden flex items-center justify-between gap-4 mt-8 pt-6 border-t border-line">
            <span className="text-sm font-semibold">Share this post</span><ShareButtons title={title} />
          </div>

          <aside className="mt-10 rounded-[20px] bg-tint-2 p-5 lg:p-[22px] flex flex-col sm:flex-row sm:items-center gap-4 lg:gap-5">
            <span className="w-12 h-12 rounded-xl bg-white text-primary grid place-items-center shrink-0"><span className="material-symbols-outlined">menu_book</span></span>
            <div className="flex-1">
              <span className="text-[12.5px] font-semibold tracking-[0.06em] uppercase text-ink-muted">From the bookshop</span>
              <b className="block text-[17px] mt-1">Go deeper with Dr. Macwealth&apos;s books</b>
            </div>
            <Link href="/books" className="h-[50px] px-5 rounded-xl bg-primary text-white font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#25168a]">Browse books<span className="material-symbols-outlined text-[20px]">arrow_forward</span></Link>
          </aside>
        </div>
      </article>

      {more.length > 0 && (
        <section className="max-w-[1240px] mx-auto px-4 lg:px-8 pt-14 lg:pt-20 pb-16 lg:pb-24">
          <div className="flex justify-between items-end gap-4 mb-6">
            <h2 className="font-display font-bold text-[22px] lg:text-[26px] tracking-[-0.015em]">Keep reading</h2>
            <Link href="/blog" className="font-semibold text-[15px] text-primary inline-flex items-center gap-1.5">All posts<span className="material-symbols-outlined text-[20px]">arrow_forward</span></Link>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-7 gap-y-10">{more.map((p) => <PostCard key={p.id} post={p} />)}</div>
        </section>
      )}
      {more.length === 0 && <div className="pb-16 lg:pb-24" />}
    </main>
  );
}
