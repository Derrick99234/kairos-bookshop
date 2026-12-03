"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { useCurrency } from "@/lib/useCurrency";
import { useCartCount } from "@/lib/useCartCount";
import { formatPrice, toCurrencyPrice } from "@/lib/price";
import { deliveryFee } from "@/lib/delivery";
import { BookCard, CardSkeleton, formatName, useBookActions, type Book } from "@/components/BookCard";
import OrderTotals from "@/components/OrderTotals";

interface Variant {
  id: string; format: string; price: number; priceUsd: number; comparePrice?: number; stock: number;
  book: { id: string; title: string; slug: string; imageUrl: string; author: string };
}
interface CartItem { id: string; quantity: number; variant: Variant }
interface Cart { items: CartItem[] }

function CartSkeleton() {
  return (
    <main className="bg-page">
      <div className="max-w-[1240px] mx-auto px-4 lg:px-8 pt-6 lg:pt-10 pb-24 animate-pulse">
        <div className="h-10 w-48 rounded bg-tint-2 mb-8" />
        <div className="grid lg:grid-cols-[minmax(0,1fr)_400px] gap-8 lg:gap-12">
          <div className="flex flex-col gap-4">{[0, 1, 2].map((i) => <div key={i} className="h-32 rounded-2xl bg-tint-2" />)}</div>
          <div className="h-72 rounded-[20px] bg-tint-2" />
        </div>
      </div>
    </main>
  );
}

function EmptyCart() {
  const [popular, setPopular] = useState<Book[] | null>(null);
  const { cardProps } = useBookActions();
  useEffect(() => {
    fetch("/api/books?featured=true&sort=featured&limit=4").then((r) => r.json()).then((d) => setPopular(d.books || [])).catch(() => setPopular([]));
  }, []);
  return (
    <main className="bg-page text-ink">
      <div className="max-w-[1000px] mx-auto px-4 lg:px-8 pt-10 lg:pt-16 pb-16 lg:pb-24">
        <div className="flex flex-col items-center text-center gap-3.5 pb-10">
          <span className="w-[72px] h-[72px] rounded-[20px] bg-tint text-primary grid place-items-center"><span className="material-symbols-outlined text-[36px]">shopping_bag</span></span>
          <h1 className="font-display font-extrabold text-[30px] lg:text-[36px] leading-[1.1] tracking-[-0.02em]">Your cart is empty</h1>
          <p className="text-[15.5px] lg:text-[16.5px] text-ink-muted max-w-[44ch]">When you add a book it will show up here. Softcopies download the moment you pay.</p>
          <div className="flex flex-wrap justify-center gap-2.5 mt-2">
            <Link href="/books" className="h-[50px] px-5 rounded-xl bg-primary text-white font-semibold inline-flex items-center gap-2 hover:bg-[#25168a]">Browse books<span className="material-symbols-outlined text-[20px]">arrow_forward</span></Link>
            <Link href="/account/wishlist" className="h-[50px] px-5 rounded-xl border border-line bg-white font-semibold inline-flex items-center hover:border-primary/50">See saved books</Link>
          </div>
        </div>
        {(popular === null || popular.length > 0) && (
          <div className="pt-10 border-t border-line">
            <h2 className="font-display font-bold text-2xl tracking-[-0.02em] mb-6">Popular right now</h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-x-3.5 gap-y-7 lg:gap-6">
              {popular === null ? [0, 1, 2, 3].map((i) => <CardSkeleton key={i} />) : popular.map((b) => <BookCard key={b.id} {...cardProps(b)} compact />)}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

export default function CartPage() {
  const { status } = useSession();
  const router = useRouter();
  const [cart, setCart] = useState<Cart | null>(null);
  const [loading, setLoading] = useState(true);
  const { currency, usdRate, deliveryFee: fee, freeDeliveryFrom } = useCurrency();
  const { optimisticRemove } = useCartCount();

  useEffect(() => {
    if (status === "unauthenticated") { router.push("/signin?callbackUrl=%2Fcart"); return; }
    if (status !== "authenticated") return;
    fetch("/api/cart").then((r) => r.json()).then(setCart).catch(() => setCart({ items: [] })).finally(() => setLoading(false));
  }, [status, router]);

  async function updateQuantity(itemId: string, delta: number) {
    const item = cart?.items.find((i) => i.id === itemId);
    if (!item) return;
    const prevQty = item.quantity;
    const qty = Math.max(1, Math.min(item.variant.stock, item.quantity + delta));
    if (qty === prevQty) return;
    const setQty = (q: number) => setCart((prev) => prev ? { ...prev, items: prev.items.map((i) => i.id === itemId ? { ...i, quantity: q } : i) } : prev);
    setQty(qty);
    try {
      const res = await fetch(`/api/cart/items/${itemId}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ quantity: qty }) });
      if (!res.ok) throw new Error();
    } catch { setQty(prevQty); }
  }

  function removeItem(itemId: string) {
    const removed = cart?.items.find((i) => i.id === itemId);
    if (!removed) return;
    setCart((prev) => prev ? { ...prev, items: prev.items.filter((i) => i.id !== itemId) } : prev);
    optimisticRemove(itemId, removed.quantity, () => setCart((prev) => prev ? { ...prev, items: [...prev.items, removed] } : prev));
  }

  if (status === "loading" || loading) return <CartSkeleton />;
  if (!cart || cart.items.length === 0) return <EmptyCart />;

  const printed = cart.items.filter((i) => i.variant.format === "HARDCOPY");
  const hasPrinted = printed.length > 0;
  const printedSubtotal = printed.reduce((s, i) => s + i.variant.price * i.quantity, 0);
  const subtotal = cart.items.reduce((s, i) => s + i.variant.price * i.quantity, 0);
  const shipping = deliveryFee(printedSubtotal, hasPrinted, fee, freeDeliveryFrom);
  const count = cart.items.reduce((n, i) => n + i.quantity, 0);
  const toFree = Math.max(0, freeDeliveryFrom - printedSubtotal);
  const money = (n: number, usd = 0) => formatPrice(toCurrencyPrice(n, usd, currency, usdRate), currency);

  const freeBar = hasPrinted && freeDeliveryFrom > 0 && (
    <div className="bg-tint-2 rounded-2xl px-4 lg:px-[18px] py-4 flex flex-col gap-2.5">
      <span className="flex items-center gap-2.5 text-[14.5px]">
        <span className="material-symbols-outlined text-[20px] text-primary">local_shipping</span>
        {toFree > 0 ? <span>Add <b>{money(toFree)}</b> more in printed books for free delivery.</span> : <span><b>You get free delivery</b> on your printed books.</span>}
      </span>
      <div className="h-1.5 rounded-full bg-white overflow-hidden"><div className="h-full bg-primary rounded-full transition-all" style={{ width: `${Math.min(100, (printedSubtotal / freeDeliveryFrom) * 100)}%` }} /></div>
    </div>
  );

  const summary = (
    <div className="bg-white border border-line rounded-[20px] p-5 lg:p-[26px] flex flex-col gap-4">
      <h2 className="font-display font-bold text-[21px]">Order summary</h2>
      <OrderTotals subtotal={subtotal} shipping={shipping} hasPrinted={hasPrinted} count={count} />
      <button type="button" onClick={() => router.push("/checkout")} className="h-[54px] rounded-xl bg-primary text-white font-semibold text-[15.5px] flex items-center justify-center gap-2 hover:bg-[#25168a]">
        <span className="material-symbols-outlined text-[20px]">lock</span>Checkout
      </button>
      <p className="text-[13px] text-ink-muted text-center flex items-center justify-center gap-1.5"><span className="material-symbols-outlined text-[16px]">verified_user</span>Secure payment by Paystack · card, transfer or USSD</p>
    </div>
  );

  return (
    <main className="bg-page text-ink">
      <div className="max-w-[1240px] mx-auto px-4 lg:px-8 pt-5 lg:pt-10 pb-10 lg:pb-24">
        <nav aria-label="Breadcrumb" className="hidden lg:flex items-center gap-2 text-[13.5px] text-ink-muted mb-3.5">
          <Link href="/" className="text-primary">Home</Link><span className="material-symbols-outlined text-[16px] text-[#8a86a3]">chevron_right</span><span>Cart</span>
        </nav>
        <div className="flex items-baseline gap-3 mb-5 lg:mb-7">
          <h1 className="font-display font-extrabold text-[30px] lg:text-[44px] leading-[1.06] tracking-[-0.02em]">Your cart</h1>
          <span className="text-[14.5px] lg:text-base text-ink-muted">{count} {count === 1 ? "item" : "items"}</span>
        </div>

        <div className="grid lg:grid-cols-[minmax(0,1fr)_400px] gap-6 lg:gap-12 items-start">
          <div className="flex flex-col gap-2">
            {freeBar}
            <ul>
              {cart.items.map((item) => {
                const v = item.variant;
                const isPrinted = v.format === "HARDCOPY";
                const line = toCurrencyPrice(v.price, v.priceUsd || 0, currency, usdRate) * item.quantity;
                return (
                  <li key={item.id} className="flex gap-3.5 lg:gap-5 py-[18px] lg:py-[22px] border-b border-line">
                    <Link href={`/books/${v.book.slug}`} className="shrink-0">
                      {v.book.imageUrl ? <img src={v.book.imageUrl} alt="" className="w-[76px] lg:w-24 aspect-[3/4.2] object-cover rounded-[3px_6px_6px_3px] shadow-[0_8px_20px_-8px_rgba(26,14,110,0.35)]" /> : <span className="w-[76px] lg:w-24 aspect-[3/4.2] rounded-md bg-tint-2 block" />}
                    </Link>
                    <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                      <div className="flex justify-between gap-3">
                        <Link href={`/books/${v.book.slug}`} className="font-semibold text-[15px] lg:text-[17px] leading-[1.3] hover:text-primary capitalize">{v.book.title.toLowerCase()}</Link>
                        <div className="text-right shrink-0">
                          <b className="text-[15.5px] lg:text-[17px]">{formatPrice(line, currency)}</b>
                          {isPrinted && item.quantity > 1 && <span className="block text-[12.5px] text-ink-muted">{money(v.price, v.priceUsd)} each</span>}
                        </div>
                      </div>
                      <span className="text-[13.5px] lg:text-sm text-ink-muted">{formatName(v.format)}</span>
                      {isPrinted ? (
                        <span className="inline-flex items-center gap-1.5 text-[13px] text-ink-muted"><span className="material-symbols-outlined text-[17px]">local_shipping</span>Delivered to your door</span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-primary"><span className="material-symbols-outlined text-[17px]">download</span>Instant download after payment</span>
                      )}
                      <div className="flex items-center justify-between lg:justify-start gap-5 mt-1.5 lg:mt-2">
                        {isPrinted ? (
                          <div className="inline-flex items-center border border-line rounded-[10px] bg-white">
                            <button type="button" onClick={() => updateQuantity(item.id, -1)} disabled={item.quantity <= 1} aria-label="Fewer" className="w-9 h-9 grid place-items-center disabled:opacity-30"><span className="material-symbols-outlined text-[18px]">remove</span></button>
                            <span className="w-7 text-center font-semibold text-[14.5px]" aria-live="polite">{item.quantity}</span>
                            <button type="button" onClick={() => updateQuantity(item.id, 1)} disabled={item.quantity >= v.stock} aria-label="More" className="w-9 h-9 grid place-items-center disabled:opacity-30"><span className="material-symbols-outlined text-[18px]">add</span></button>
                          </div>
                        ) : <span className="text-[13.5px] text-ink-muted">Quantity 1</span>}
                        <button type="button" onClick={() => removeItem(item.id)} className="inline-flex items-center gap-1 text-[13.5px] font-semibold text-ink-muted hover:text-secondary">
                          <span className="material-symbols-outlined text-[18px]">delete</span>Remove
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
            <Link href="/books" className="hidden lg:inline-flex items-center gap-1.5 font-semibold text-[15px] text-primary mt-3"><span className="material-symbols-outlined text-[20px]">arrow_back</span>Continue shopping</Link>
          </div>
          <div className="lg:sticky lg:top-24">{summary}</div>
        </div>
      </div>

      {/* Mobile: total + checkout stay in reach */}
      <div className="lg:hidden sticky bottom-0 z-40 bg-white border-t border-line px-4 pt-3 pb-4 flex items-center gap-3.5">
        <div><span className="block text-[12.5px] text-ink-muted">Total</span><b className="text-lg">{money(subtotal + shipping)}</b></div>
        <button type="button" onClick={() => router.push("/checkout")} className="flex-1 h-[50px] rounded-xl bg-primary text-white font-semibold flex items-center justify-center gap-2"><span className="material-symbols-outlined text-[20px]">lock</span>Checkout</button>
      </div>
    </main>
  );
}
