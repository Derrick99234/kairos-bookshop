"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function NotFoundSearch() {
  const router = useRouter();
  const [q, setQ] = useState("");
  return (
    <form role="search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) router.push(`/books?search=${encodeURIComponent(q.trim())}`); }}
      className="w-full max-w-[460px] flex items-center gap-2.5 h-[52px] px-4 rounded-[14px] border border-line bg-white text-ink-muted focus-within:border-primary focus-within:ring-[3px] focus-within:ring-tint">
      <span className="material-symbols-outlined text-[20px]">search</span>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search books" aria-label="Search books" className="flex-1 min-w-0 bg-transparent outline-none text-[15px] text-ink placeholder:text-[#8a86a3]" />
    </form>
  );
}
