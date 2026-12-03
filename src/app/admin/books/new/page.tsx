"use client";

import { useEffect, useState } from "react";
import BookEditor from "@/components/admin/BookEditor";
import { api, Spinner } from "@/components/admin/ui";

export default function NewBookPage() {
  const [featuredCount, setFeaturedCount] = useState<number | null>(null);
  useEffect(() => {
    api<{ books: unknown[] }>("/api/admin/featured").then((d) => setFeaturedCount(d.books.length)).catch(() => setFeaturedCount(4));
  }, []);
  if (featuredCount === null) return <Spinner />;
  return <BookEditor book={null} featuredCount={featuredCount} />;
}
