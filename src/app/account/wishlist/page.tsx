"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import AccountShell, { EmptyState } from "@/components/account/AccountShell";
import { BookCard, CardSkeleton, useBookActions, type Book } from "@/components/BookCard";

interface WishlistItem { id: string; bookId: string; book: Book }

export default function SavedBooksPage() {
  const { status } = useSession();
  const { cardProps } = useBookActions();
  const [items, setItems] = useState<WishlistItem[] | null>(null);

  useEffect(() => {
    if (status !== "authenticated") return;
    fetch("/api/wishlist").then((r) => r.json()).then((d) => setItems(Array.isArray(d) ? d : [])).catch(() => setItems([]));
  }, [status]);

  async function remove(book: Book) {
    const prev = items;
    setItems((cur) => cur?.filter((i) => i.bookId !== book.id) ?? cur);
    try {
      const res = await fetch(`/api/wishlist/${book.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
    } catch { setItems(prev); }
  }

  const n = items?.length ?? 0;
  return (
    <AccountShell title="Saved books" sub={items && n > 0 ? `${n} ${n === 1 ? "book" : "books"} you saved for later.` : undefined}>
      {items === null ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3.5 gap-y-7 lg:gap-x-6 lg:gap-y-9">{[0, 1, 2].map((i) => <CardSkeleton key={i} />)}</div>
      ) : n === 0 ? (
        <EmptyState icon="favorite" title="Nothing saved yet" text="Tap the heart on any book to keep it here for later." action={{ href: "/books", label: "Browse books" }} />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3.5 gap-y-7 lg:gap-x-6 lg:gap-y-9">
          {items.map((i) => <BookCard key={i.id} {...cardProps(i.book)} wished onWish={remove} />)}
        </div>
      )}
    </AccountShell>
  );
}
