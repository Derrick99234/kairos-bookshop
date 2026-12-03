"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useCurrency } from "@/lib/useCurrency";
import { useCartCount } from "@/lib/useCartCount";
import { formatPrice, toCurrencyPrice, toCurrencyCompare } from "@/lib/price";

export interface Variant {
  id: string; format: string; price: number; comparePrice: number; priceUsd: number; comparePriceUsd: number; stock: number;
}
export interface Book {
  id: string; title: string; slug: string; author: string;
  imageUrl: string; featured?: boolean;
  category: { id: string; name: string; slug: string };
  variants: Variant[];
  _count?: { audioLinks?: number };
}

/** Short topic names for tight spaces (cards, tabs). */
export const SHORT_LABELS: Record<string, string> = { "Pastoral ministry and Church Growth": "Church growth", "Finances/Giving": "Giving" };

export function getBestVariant(book: Book): Variant | null {
  const inStock = book.variants.filter((v) => v.stock > 0);
  if (inStock.length > 0) return inStock.reduce((a, b) => (a.price < b.price ? a : b));
  return book.variants.length > 0 ? book.variants[0] : null;
}

export const formatName = (f: string) => {
  const u = f.toUpperCase();
  if (u === "SOFTCOPY") return "Softcopy";
  if (u === "HARDCOPY") return "Printed";
  return f.charAt(0) + f.slice(1).toLowerCase();
};

/** Wishlist + add-to-cart state shared by every grid of book cards. */
export function useBookActions() {
  const { data: session } = useSession();
  const router = useRouter();
  const { optimisticAdd } = useCartCount();
  const [wish, setWish] = useState<Set<string>>(new Set());
  const [addedId, setAddedId] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    fetch("/api/wishlist").then((r) => r.json()).then((items) => {
      if (Array.isArray(items)) setWish(new Set(items.map((i: { bookId: string }) => i.bookId)));
    }).catch(() => {});
  }, [session]);

  const toSignIn = useCallback(() => {
    const here = window.location.pathname + window.location.search;
    router.push(`/signin?callbackUrl=${encodeURIComponent(here)}`);
  }, [router]);

  const addToCart = useCallback((book: Book) => {
    if (!session) return toSignIn();
    const v = getBestVariant(book);
    if (!v) return;
    optimisticAdd(v.id);
    setAddedId(book.id);
    setTimeout(() => setAddedId((cur) => (cur === book.id ? null : cur)), 1500);
  }, [session, toSignIn, optimisticAdd]);

  const toggleWish = useCallback(async (book: Book) => {
    if (!session) return toSignIn();
    const had = wish.has(book.id);
    const apply = (on: boolean) => setWish((s) => {
      const n = new Set(s);
      if (on) n.add(book.id); else n.delete(book.id);
      return n;
    });
    apply(!had);
    try {
      const res = await fetch("/api/wishlist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bookId: book.id }) });
      if (!res.ok) throw new Error();
    } catch {
      apply(had);
    }
  }, [session, toSignIn, wish]);

  const cardProps = (b: Book) => ({ book: b, wished: !!session && wish.has(b.id), onWish: toggleWish, onAdd: addToCart, added: addedId === b.id });
  return { cardProps };
}

export function BookCard({ book, wished, onWish, onAdd, added, compact }: {
  book: Book; wished: boolean; onWish: (b: Book) => void; onAdd: (b: Book) => void; added: boolean; compact?: boolean;
}) {
  const { currency, usdRate } = useCurrency();
  const best = getBestVariant(book);
  const price = best ? toCurrencyPrice(best.price, best.priceUsd || 0, currency, usdRate) : 0;
  const compare = best ? toCurrencyCompare(best.comparePrice || 0, best.comparePriceUsd || 0, currency, usdRate) : 0;
  const many = book.variants.length > 1;
  return (
    <article className="group flex flex-col gap-2.5 lg:gap-3.5 min-w-0">
      <div className="relative rounded-[10px] lg:rounded-xl overflow-hidden aspect-[3/4] bg-tint-2 shadow-[0_1px_2px_rgba(26,24,48,0.06),0_8px_24px_-8px_rgba(49,31,164,0.18)]">
        <Link href={`/books/${book.slug}`} aria-label={book.title} className="block w-full h-full">
          {book.imageUrl ? (
            <img src={book.imageUrl} alt={`${book.title} cover`} loading="lazy" className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
          ) : (
            <span className="w-full h-full grid place-items-center bg-ink-deep text-white font-display font-bold text-center p-4 leading-tight">{book.title}</span>
          )}
        </Link>
        <button type="button" onClick={() => onWish(book)} aria-label={wished ? "Remove from saved books" : "Save book"} aria-pressed={wished}
          className={`absolute top-1.5 right-1.5 lg:top-2.5 lg:right-2.5 w-[34px] h-[34px] lg:w-[38px] lg:h-[38px] rounded-full bg-white/90 grid place-items-center transition-transform active:scale-90 ${wished ? "text-secondary" : "text-ink"}`}>
          <span className="material-symbols-outlined text-[18px] lg:text-[20px]" style={wished ? { fontVariationSettings: "'FILL' 1" } : undefined}>favorite</span>
        </button>
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-[11px] lg:text-xs font-semibold tracking-[0.08em] uppercase text-ink-muted truncate">{SHORT_LABELS[book.category.name] || book.category.name}</span>
        <Link href={`/books/${book.slug}`} className="text-ink hover:text-primary"><h3 className="text-[14.5px] lg:text-base font-semibold leading-[1.3] line-clamp-2 capitalize">{book.title.toLowerCase()}</h3></Link>
        {!compact && <span className="hidden sm:block text-[13px] text-ink-muted">{book.variants.map((v) => formatName(v.format)).join(" · ")}</span>}
        {(book._count?.audioLinks || 0) > 0 && (
          <span className="flex items-center gap-1 text-[12.5px] lg:text-[13px] font-semibold text-primary">
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">headphones</span>Audiobook available
          </span>
        )}
        <div className="flex items-center justify-between gap-2 mt-1">
          <span className="font-bold text-[15px] lg:text-[17px] text-ink">
            {many && <span className="font-normal text-ink-muted text-xs lg:text-[13px]">from </span>}
            {best ? formatPrice(price, currency) : ""}
            {compare > price && <s className="font-normal text-[#8a86a3] text-xs lg:text-[13.5px] ml-1">{formatPrice(compare, currency)}</s>}
          </span>
          <button type="button" onClick={() => onAdd(book)} aria-label={`Add ${book.title} to cart`}
            className={`w-[38px] h-[38px] lg:w-[42px] lg:h-[42px] shrink-0 rounded-full grid place-items-center transition-colors ${added ? "bg-[#127a4a] text-white" : "bg-tint text-primary hover:bg-primary hover:text-white"}`}>
            <span className="material-symbols-outlined text-[19px] lg:text-[20px]">{added ? "check" : "add_shopping_cart"}</span>
          </button>
        </div>
      </div>
    </article>
  );
}

export function CardSkeleton() {
  return (
    <div className="flex flex-col gap-3 animate-pulse">
      <div className="aspect-[3/4] rounded-xl bg-tint-2" />
      <div className="h-3 w-16 rounded bg-tint-2" /><div className="h-4 w-36 rounded bg-tint-2" /><div className="h-4 w-20 rounded bg-tint-2" />
    </div>
  );
}
