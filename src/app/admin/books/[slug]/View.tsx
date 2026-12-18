"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import BookEditor, { type EditorBook } from "@/components/admin/BookEditor";
import { api, Empty, Spinner } from "@/components/admin/ui";
import { usePathParam } from "@/lib/usePathParam";

export default function EditBookPage() {
  const slug = usePathParam(2);
  const [data, setData] = useState<{ book: EditorBook; featuredCount: number } | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (!slug) return;
    api<{ book: EditorBook; featuredCount: number }>(`/api/admin/books/${slug}`).then(setData).catch(() => setMissing(true));
  }, [slug]);

  if (missing) return <Empty icon="search_off" title="Book not found"><Link href="/admin/books" className="text-primary font-semibold">Back to books</Link></Empty>;
  if (!data) return <Spinner />;
  // key: remount with fresh state if the slug changes after a rename.
  return <BookEditor key={data.book.slug} book={data.book} featuredCount={data.featuredCount} />;
}
