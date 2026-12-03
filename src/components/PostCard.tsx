"use client";

import Link from "next/link";
import { decodeText, readMins, type BlogPost } from "@/lib/blog";

export function PostImage({ post, className }: { post: BlogPost; className: string }) {
  return post.imageUrl
    ? <img src={post.imageUrl} alt="" loading="lazy" className={`w-full object-cover ${className}`} />
    : <div className={`w-full bg-ink-deep grid place-items-center ${className}`}><span className="material-symbols-outlined text-[48px] text-lilac">auto_stories</span></div>;
}

export default function PostCard({ post }: { post: BlogPost }) {
  const excerpt = decodeText(post.excerpt);
  return (
    <Link href={`/blog/${post.slug}`} className="group flex flex-col gap-3 min-w-0">
      <div className="overflow-hidden rounded-2xl"><PostImage post={post} className="aspect-[3/2] transition-transform duration-500 group-hover:scale-[1.03]" /></div>
      <span className="text-[12.5px] font-semibold tracking-[0.06em] uppercase text-ink-muted">{decodeText(post.category)} · {readMins(post)} min read</span>
      <b className="font-display text-[19px] lg:text-[21px] leading-[1.22] font-bold text-ink group-hover:text-primary transition-colors">{decodeText(post.title)}</b>
      {excerpt && <p className="hidden sm:block text-[14.5px] leading-relaxed text-ink-muted line-clamp-3">{excerpt}</p>}
    </Link>
  );
}

