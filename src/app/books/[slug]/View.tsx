"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/session";
import Link from "next/link";
import { useCurrency } from "@/lib/useCurrency";
import { useCartCount } from "@/lib/useCartCount";
import { formatPrice, toCurrencyPrice, toCurrencyCompare } from "@/lib/price";
import AudiobookMenu from "@/components/AudiobookMenu";
import { DeliveryNote } from "@/components/DeliveryNote";
import { BookCard, SHORT_LABELS, formatName, useBookActions, type Book as CardBook } from "@/components/BookCard";
import type { AudioLink } from "@/lib/audiobook";
import { usePathParam } from "@/lib/usePathParam";

interface Review {
  id: string; rating: number; comment: string; createdAt: string;
  user: { name: string };
}
interface Variant {
  id: string; format: string; price: number; comparePrice: number; priceUsd: number; comparePriceUsd: number; stock: number; sku: string;
}
interface Book {
  id: string; title: string; slug: string; author: string; description: string;
  isbn: string; pages: number;
  imageUrl: string; images: string;
  category: { id: string; name: string; slug: string };
  variants: Variant[];
  audioLinks?: AudioLink[];
  reviews: Review[];
}

const FULL_LABELS: Record<string, string> = { "Pastoral ministry and Church Growth": "Pastoral Ministry & Church Growth", "Finances/Giving": "Finances & Giving" };
const FORMAT_NOTES: Record<string, string> = { SOFTCOPY: "Instant PDF download", HARDCOPY: "Delivery fee depends on your location", AUDIO_BOOK: "Audio download" };
const H2 = "font-display font-bold text-2xl lg:text-[30px] tracking-[-0.02em] text-ink";

function Stars({ value, size = 18 }: { value: number; size?: number }) {
  return (
    <span className="inline-flex text-secondary" aria-hidden="true">
      {Array.from({ length: 5 }).map((_, i) => (
        <span key={i} className="material-symbols-outlined" style={{ fontSize: size, fontVariationSettings: `'FILL' ${i < Math.round(value) ? 1 : 0}` }}>star</span>
      ))}
    </span>
  );
}

function Perks() {
  return (
    <ul className="flex flex-col gap-2.5 text-sm text-ink-muted">
      <li className="flex gap-2.5 items-center"><span className="material-symbols-outlined text-[20px] text-primary">download</span>Softcopies go to your library the moment you pay</li>
      <li className="flex gap-2.5 items-center"><span className="material-symbols-outlined text-[20px] text-primary self-start">local_shipping</span><span>Printed copies delivered across Nigeria and abroad.<DeliveryNote className="mt-1 text-[13px] leading-relaxed" /></span></li>
      <li className="flex gap-2.5 items-center"><span className="material-symbols-outlined text-[20px] text-primary">lock</span>Secure checkout by Paystack</li>
    </ul>
  );
}

function PageSkeleton() {
  return (
    <main className="bg-page">
      <div className="max-w-[1240px] mx-auto px-4 lg:px-8 pt-4 lg:pt-8 pb-24 animate-pulse">
        <div className="hidden lg:block h-4 w-56 rounded bg-tint-2 mb-6" />
        <div className="grid lg:grid-cols-2 gap-6 lg:gap-16">
          <div className="aspect-[4/3.6] lg:aspect-square rounded-3xl bg-tint-2" />
          <div className="flex flex-col gap-4 pt-2">
            <div className="h-3 w-40 rounded bg-tint-2" />
            <div className="h-11 w-4/5 rounded bg-tint-2" />
            <div className="h-4 w-48 rounded bg-tint-2" />
            <div className="h-20 rounded-2xl bg-tint-2 mt-4" />
            <div className="h-14 rounded-xl bg-tint-2" />
          </div>
        </div>
      </div>
    </main>
  );
}

export default function BookDetail() {
  const params = { slug: usePathParam(1) };
  const router = useRouter();
  const { data: session } = useSession();
  const { currency, usdRate } = useCurrency();
  const { optimisticAdd } = useCartCount();
  const { cardProps } = useBookActions();

  const [book, setBook] = useState<Book | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const [wishlisted, setWishlisted] = useState(false);
  const [related, setRelated] = useState<CardBook[]>([]);
  const [descExpanded, setDescExpanded] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const [reviewDone, setReviewDone] = useState(false);

  const slug = params?.slug as string | undefined;
  const here = `/books/${slug ?? ""}`;
  const toSignIn = () => router.push(`/signin?callbackUrl=${encodeURIComponent(here)}`);

  useEffect(() => {
    if (!slug) return;
    fetch(`/api/books/${slug}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((b: Book) => {
        setBook(b);
        setSelectedId((b.variants.find((v) => v.stock > 0) || b.variants[0])?.id ?? null);
        fetch(`/api/books?category=${b.category.id}&limit=5`).then((r) => r.json())
          .then((d) => setRelated((d.books || []).filter((x: CardBook) => x.id !== b.id).slice(0, 4))).catch(() => {});
      })
      .catch(() => router.push("/books"))
      .finally(() => setLoading(false));
  }, [slug, router]);

  useEffect(() => {
    if (!session || !book) return;
    fetch("/api/wishlist").then((r) => r.json()).then((items) => {
      if (Array.isArray(items)) setWishlisted(items.some((i: { bookId: string }) => i.bookId === book.id));
    }).catch(() => {});
  }, [session, book]);

  if (loading) return <PageSkeleton />;
  if (!book) return null;

  const selected = book.variants.find((v) => v.id === selectedId) || book.variants[0];
  const inStock = !!selected && selected.stock > 0;
  const isPrinted = selected?.format === "HARDCOPY";
  const priceOf = (v: Variant) => toCurrencyPrice(v.price, v.priceUsd || 0, currency, usdRate);
  const compareOf = (v: Variant) => toCurrencyCompare(v.comparePrice || 0, v.comparePriceUsd || 0, currency, usdRate);
  const total = selected ? priceOf(selected) * (isPrinted ? quantity : 1) : 0;
  const avgRating = book.reviews.length ? book.reviews.reduce((s, r) => s + r.rating, 0) / book.reviews.length : 0;
  const topic = SHORT_LABELS[book.category.name] || book.category.name;
  const title = book.title.toLowerCase();

  function addToCart() {
    if (!selected || !inStock) return;
    if (!session) return toSignIn();
    optimisticAdd(selected.id, isPrinted ? quantity : 1);
    setAdded(true);
    setTimeout(() => setAdded(false), 2000);
  }

  async function toggleWishlist() {
    if (!book) return;
    if (!session) return toSignIn();
    const prev = wishlisted;
    setWishlisted(!prev);
    try {
      const res = await fetch("/api/wishlist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bookId: book.id }) });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setWishlisted(!!data.wishlisted);
    } catch { setWishlisted(prev); }
  }

  async function submitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!book) return;
    setReviewSubmitting(true);
    setReviewError("");
    try {
      const res = await fetch("/api/reviews", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bookId: book.id, rating: reviewRating, comment: reviewComment }) });
      if (!res.ok) { const d = await res.json().catch(() => ({})); setReviewError(d.error || "We couldn't post your review. Please try again."); return; }
      setReviewDone(true);
      setReviewComment("");
      setReviewRating(5);
      const updated = await fetch(`/api/books/${slug}`).then((r) => r.json());
      setBook(updated);
    } catch { setReviewError("Something went wrong. Please try again."); }
    finally { setReviewSubmitting(false); }
  }

  const details: [string, string][] = [
    ["Author", book.author],
    ["Topic", FULL_LABELS[book.category.name] || book.category.name],
    ["Formats", book.variants.map((v) => formatName(v.format)).join(", ")],
    ...(book.pages ? [["Pages", String(book.pages)] as [string, string]] : []),
    ...(book.isbn ? [["ISBN", book.isbn] as [string, string]] : []),
  ];

  return (
    <main className="bg-page text-ink">
      {/* ---------- Purchase area ---------- */}
      <section className="max-w-[1240px] mx-auto px-4 lg:px-8 pt-4 lg:pt-8">
        <nav aria-label="Breadcrumb" className="hidden lg:flex items-center gap-2 text-[13.5px] text-ink-muted">
          <Link href="/" className="text-primary hover:text-[#25168a]">Home</Link>
          <span className="material-symbols-outlined text-[16px] text-[#8a86a3]">chevron_right</span>
          <Link href="/books" className="text-primary hover:text-[#25168a]">Shop</Link>
          <span className="material-symbols-outlined text-[16px] text-[#8a86a3]">chevron_right</span>
          <Link href={`/books?category=${book.category.id}`} className="text-primary hover:text-[#25168a]">{topic}</Link>
        </nav>

        <div className="grid lg:grid-cols-2 gap-6 lg:gap-16 lg:mt-6 items-start">
          <div className="lg:sticky lg:top-24 bg-tint-2 rounded-3xl lg:rounded-[28px] p-8 lg:p-16 grid place-items-center">
            {book.imageUrl ? (
              <img src={book.imageUrl} alt={`${book.title} cover`} className="w-[190px] lg:w-[340px] aspect-[3/4.4] object-cover rounded-[4px_9px_9px_4px] lg:rounded-[6px_12px_12px_6px] shadow-[0_40px_80px_-30px_rgba(26,14,110,0.55)]" />
            ) : (
              <div className="w-[190px] lg:w-[340px] aspect-[3/4.4] rounded-xl bg-ink-deep text-white font-display font-bold text-xl lg:text-3xl grid place-items-center text-center p-6 capitalize">{title}</div>
            )}
          </div>

          <div className="flex flex-col gap-5 lg:gap-6 lg:pt-2">
            <div>
              <span className="text-[11.5px] lg:text-[12.5px] font-semibold tracking-[0.08em] uppercase text-ink-muted">
                <span className="lg:hidden">{topic}</span><span className="hidden lg:inline">{FULL_LABELS[book.category.name] || book.category.name}</span>
              </span>
              <h1 className="mt-2 lg:mt-2.5 font-display font-extrabold text-[32px] lg:text-[46px] leading-[1.05] tracking-[-0.02em] capitalize">{title}</h1>
              <p className="mt-2 lg:mt-3 text-[15px] lg:text-base text-ink-muted">by <span className="font-semibold text-primary">{book.author}</span></p>
              {book.reviews.length > 0 && (
                <a href="#reviews" className="mt-3 inline-flex items-center gap-2 text-sm text-ink-muted hover:text-ink">
                  <Stars value={avgRating} /><span>{avgRating.toFixed(1)} · {book.reviews.length} {book.reviews.length === 1 ? "review" : "reviews"}</span>
                </a>
              )}
            </div>

            {book.variants.length > 0 && (
              <fieldset>
                <legend className="mb-2.5 text-sm font-semibold">{book.variants.length > 1 ? "Choose a format" : "Format"}</legend>
                <div className="flex flex-col sm:flex-row gap-2.5 lg:gap-3">
                  {book.variants.map((v) => {
                    const on = v.id === selected?.id;
                    const out = v.stock <= 0;
                    const cmp = compareOf(v);
                    return (
                      <label key={v.id} className={`flex-1 flex gap-3 items-start p-4 rounded-[14px] transition-colors ${out ? "opacity-55 cursor-not-allowed border border-line bg-white" : on ? "border-2 border-primary bg-page cursor-pointer" : "border border-line bg-white hover:border-primary/50 cursor-pointer"}`}>
                        <input type="radio" name="format" className="peer sr-only" checked={on} disabled={out} onChange={() => { setSelectedId(v.id); setQuantity(1); }} />
                        <span className={`mt-0.5 w-[18px] h-[18px] rounded-full box-border shrink-0 peer-focus-visible:ring-[3px] peer-focus-visible:ring-tint ${on ? "border-[5px] border-primary" : "border-[1.5px] border-lilac"}`} />
                        <span className="flex-1 min-w-0">
                          <span className="flex justify-between gap-2 text-[15px]">
                            <b>{formatName(v.format)}</b>
                            <span className="text-right">
                              <b>{formatPrice(priceOf(v), currency)}</b>
                              {cmp > priceOf(v) && <s className="block text-xs font-normal text-[#8a86a3]">{formatPrice(cmp, currency)}</s>}
                            </span>
                          </span>
                          <span className="block mt-0.5 text-[13px] text-ink-muted">{out ? "Out of stock" : FORMAT_NOTES[v.format] || ""}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            )}

            {isPrinted && inStock && (
              <div className="flex items-center gap-3">
                <span className="text-sm font-semibold">Quantity</span>
                <div className="inline-flex items-center rounded-xl border border-line bg-white">
                  <button type="button" onClick={() => setQuantity(Math.max(1, quantity - 1))} aria-label="Fewer" className="w-11 h-11 grid place-items-center text-ink disabled:opacity-30" disabled={quantity <= 1}><span className="material-symbols-outlined text-[20px]">remove</span></button>
                  <span className="w-10 text-center font-semibold" aria-live="polite">{quantity}</span>
                  <button type="button" onClick={() => setQuantity(Math.min(selected.stock, quantity + 1))} aria-label="More" className="w-11 h-11 grid place-items-center text-ink disabled:opacity-30" disabled={quantity >= selected.stock}><span className="material-symbols-outlined text-[20px]">add</span></button>
                </div>
                {selected.stock <= 5 && <span className="text-[13px] text-secondary">Only {selected.stock} left</span>}
              </div>
            )}

            <div className="flex gap-2.5">
              <button type="button" onClick={addToCart} disabled={!inStock}
                className={`flex-1 h-[52px] lg:h-[54px] rounded-xl text-white text-[15.5px] lg:text-base font-semibold flex items-center justify-center gap-2.5 transition-colors disabled:bg-[#8a86a3] disabled:cursor-not-allowed ${added ? "bg-[#127a4a]" : "bg-primary hover:bg-[#25168a]"}`}>
                <span className="material-symbols-outlined text-[20px]">{added ? "check" : "add_shopping_cart"}</span>
                {!inStock ? "Out of stock" : added ? "Added to cart" : `Add to cart · ${formatPrice(total, currency)}`}
              </button>
              <button type="button" onClick={toggleWishlist} aria-label={wishlisted ? "Remove from saved books" : "Save book"} aria-pressed={wishlisted}
                className={`w-[52px] h-[52px] lg:w-[54px] lg:h-[54px] shrink-0 rounded-xl border bg-white grid place-items-center transition-colors ${wishlisted ? "border-secondary text-secondary" : "border-line text-ink hover:border-primary/50"}`}>
                <span className="material-symbols-outlined" style={wishlisted ? { fontVariationSettings: "'FILL' 1" } : undefined}>favorite</span>
              </button>
            </div>

            <AudiobookMenu links={book.audioLinks || []} title={book.title} cover={book.imageUrl} />

            <div className="pt-5 border-t border-line"><Perks /></div>
          </div>
        </div>
      </section>

      {/* ---------- About + details ---------- */}
      <section className="max-w-[1240px] mx-auto px-4 lg:px-8 pt-14 lg:pt-24">
        <div className="grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-10 lg:gap-16">
          {book.description && (
            <div>
              <h2 className={`${H2} mb-3 lg:mb-4`}>About this book</h2>
              <div className={`text-[15px] lg:text-base leading-[1.75] text-[#3d3a55] whitespace-pre-line ${!descExpanded && book.description.length > 600 ? "line-clamp-[9]" : ""}`}>{book.description}</div>
              {book.description.length > 600 && (
                <button type="button" onClick={() => setDescExpanded(!descExpanded)} className="mt-3 inline-flex items-center gap-1 text-[15px] font-semibold text-primary hover:text-[#25168a]">
                  {descExpanded ? "Show less" : "Read more"}<span className="material-symbols-outlined text-[20px]">{descExpanded ? "expand_less" : "expand_more"}</span>
                </button>
              )}
            </div>
          )}
          <div>
            <h2 className={`${H2} mb-3 lg:mb-4`}>Details</h2>
            <dl className="rounded-2xl border border-line bg-white divide-y divide-line">
              {details.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 px-5 py-3.5 text-[15px]">
                  <dt className="text-ink-muted">{k}</dt><dd className="font-medium text-right">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {/* ---------- Reviews ---------- */}
      <section id="reviews" className="max-w-[1240px] mx-auto px-4 lg:px-8 pt-14 lg:pt-24 scroll-mt-24">
        <div className="grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-10 lg:gap-16 items-start">
          <div>
            <div className="flex items-baseline justify-between gap-4 mb-4 lg:mb-5">
              <h2 className={H2}>Reader reviews</h2>
              {book.reviews.length > 0 && <span className="inline-flex items-center gap-2 text-sm text-ink-muted"><Stars value={avgRating} size={16} />{avgRating.toFixed(1)} from {book.reviews.length}</span>}
            </div>
            {book.reviews.length > 0 ? (
              <ul className="flex flex-col gap-3">
                {book.reviews.map((r) => (
                  <li key={r.id} className="rounded-2xl border border-line bg-white p-5">
                    <div className="flex items-center justify-between gap-3 mb-2">
                      <div className="flex items-center gap-3">
                        <span className="w-9 h-9 rounded-full bg-tint text-primary font-bold grid place-items-center">{r.user.name.charAt(0).toUpperCase()}</span>
                        <div><b className="block text-[15px]">{r.user.name}</b><Stars value={r.rating} size={15} /></div>
                      </div>
                      <span className="text-[13px] text-ink-muted">{new Date(r.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</span>
                    </div>
                    {r.comment && <p className="text-[15px] leading-relaxed text-[#3d3a55]">{r.comment}</p>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-ink-muted">No reviews yet. If you&apos;ve read this book, share what it meant to you.</p>
            )}
          </div>

          <div className="lg:sticky lg:top-24">
            {session ? (
              reviewDone ? (
                <div role="status" className="flex gap-2.5 items-start rounded-2xl bg-tint text-primary p-5">
                  <span className="material-symbols-outlined">check_circle</span><span>Thank you. Your review is posted.</span>
                </div>
              ) : (
                <form onSubmit={submitReview} className="rounded-2xl border border-line bg-white p-5 lg:p-6 flex flex-col gap-4">
                  <h3 className="font-display font-bold text-xl">Write a review</h3>
                  {reviewError && <p role="alert" className="rounded-xl bg-blush text-secondary px-3.5 py-3 text-sm">{reviewError}</p>}
                  <div>
                    <span className="block mb-1.5 text-sm font-semibold">Your rating</span>
                    <div className="flex items-center gap-1" role="radiogroup" aria-label="Rating">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <button key={i} type="button" role="radio" aria-checked={reviewRating === i + 1} aria-label={`${i + 1} star${i ? "s" : ""}`} onClick={() => setReviewRating(i + 1)} className="text-secondary p-0.5">
                          <span className="material-symbols-outlined text-[28px]" style={{ fontVariationSettings: `'FILL' ${i < reviewRating ? 1 : 0}` }}>star</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <label className="block">
                    <span className="block mb-1.5 text-sm font-semibold">Your review</span>
                    <textarea value={reviewComment} onChange={(e) => setReviewComment(e.target.value)} placeholder="What did this book teach you?" className="w-full min-h-28 rounded-xl border border-line px-3.5 py-3 text-[15px] outline-none focus:border-primary focus:ring-[3px] focus:ring-tint resize-y" />
                  </label>
                  <button disabled={reviewSubmitting} className="h-12 rounded-xl bg-primary text-white font-semibold hover:bg-[#25168a] disabled:opacity-60">{reviewSubmitting ? "Posting…" : "Post review"}</button>
                </form>
              )
            ) : (
              <div className="rounded-2xl border border-line bg-white p-5 lg:p-6">
                <h3 className="font-display font-bold text-xl">Read this book?</h3>
                <p className="mt-1.5 text-[15px] text-ink-muted">Sign in to leave a review for other readers.</p>
                <Link href={`/signin?callbackUrl=${encodeURIComponent(here + "#reviews")}`} className="mt-4 inline-flex h-11 px-5 items-center rounded-xl border border-line font-semibold text-primary hover:border-primary">Sign in to review</Link>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ---------- More on this topic ---------- */}
      {related.length > 0 && (
        <section className="max-w-[1240px] mx-auto px-4 lg:px-8 pt-14 lg:pt-24 pb-16 lg:pb-24">
          <div className="flex justify-between items-end gap-4 mb-5 lg:mb-7">
            <h2 className={H2}>More on {topic.toLowerCase()}</h2>
            <Link href={`/books?category=${book.category.id}`} className="shrink-0 text-[15px] font-semibold text-primary inline-flex items-center gap-1.5 group">See all<span className="material-symbols-outlined text-[20px] transition-transform group-hover:translate-x-1">arrow_forward</span></Link>
          </div>
          <div className="flex lg:grid lg:grid-cols-4 gap-3.5 lg:gap-6 overflow-x-auto no-scrollbar snap-x -mx-4 px-4 lg:mx-0 lg:px-0">
            {related.map((b) => <div key={b.id} className="snap-start shrink-0 w-[46%] sm:w-[30%] lg:w-auto"><BookCard {...cardProps(b)} compact /></div>)}
          </div>
        </section>
      )}
      {related.length === 0 && <div className="pb-16 lg:pb-24" />}
    </main>
  );
}
