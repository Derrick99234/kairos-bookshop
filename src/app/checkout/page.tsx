"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { useCurrency } from "@/lib/useCurrency";
import { formatPrice, toCurrencyPrice } from "@/lib/price";
import { deliveryFee } from "@/lib/delivery";
import { NIGERIAN_STATES } from "@/lib/nigeria";
import { formatName } from "@/components/BookCard";
import { Wordmark } from "@/components/Header";
import OrderTotals from "@/components/OrderTotals";

interface Variant {
  id: string; format: string; price: number; priceUsd: number; stock: number;
  book: { id: string; title: string; slug: string; imageUrl: string; author: string };
}
interface CartItem { id: string; quantity: number; variant: Variant }
interface Address { id: string; label: string; street: string; city: string; state: string; country: string; isDefault: boolean }

const inputCls = "w-full h-12 px-3.5 rounded-xl border border-line bg-white text-[15px] text-ink placeholder:text-[#8a86a3] outline-none focus:border-primary focus:ring-[3px] focus:ring-tint transition-shadow";

function TopBar() {
  return (
    <header className="bg-white border-b border-line">
      <div className="max-w-[1240px] mx-auto px-4 lg:px-8 h-[60px] lg:h-[72px] flex items-center justify-between">
        <Link href="/" aria-label="Kairos Bookshop home"><span className="lg:hidden"><Wordmark size="sm" /></span><span className="hidden lg:block"><Wordmark /></span></Link>
        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted"><span className="material-symbols-outlined text-[18px]">lock</span>Secure checkout</span>
      </div>
    </header>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="bg-white border border-line rounded-[20px] p-5 lg:p-7 flex flex-col gap-[18px]">
      <div className="flex items-center gap-3">
        <span className="w-[30px] h-[30px] rounded-full bg-primary text-white font-bold text-sm grid place-items-center shrink-0">{n}</span>
        <h2 className="font-display font-bold text-xl lg:text-[22px]">{title}</h2>
      </div>
      {children}
    </section>
  );
}

function Choice({ checked, onChange, title, sub, name }: { checked: boolean; onChange: () => void; title: string; sub: string; name: string }) {
  return (
    <label className={`flex gap-3 items-start p-4 rounded-[14px] cursor-pointer transition-colors ${checked ? "border-2 border-primary bg-page" : "border border-line bg-white hover:border-primary/50"}`}>
      <input type="radio" name={name} checked={checked} onChange={onChange} className="peer sr-only" />
      <span className={`mt-0.5 w-[18px] h-[18px] rounded-full box-border shrink-0 peer-focus-visible:ring-[3px] peer-focus-visible:ring-tint ${checked ? "border-[5px] border-primary" : "border-[1.5px] border-lilac"}`} />
      <span className="flex-1 min-w-0"><b className="block text-[15px]">{title}</b><span className="text-sm text-ink-muted leading-normal">{sub}</span></span>
    </label>
  );
}

export default function CheckoutPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const { currency, usdRate, deliveryFee: fee, freeDeliveryFrom } = useCurrency();
  const [items, setItems] = useState<CartItem[] | null>(null);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [addressId, setAddressId] = useState<string>("new");
  const [street, setStreet] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [summaryOpen, setSummaryOpen] = useState(false);

  useEffect(() => {
    if (status === "unauthenticated") { router.push("/signin?callbackUrl=%2Fcheckout"); return; }
    if (status !== "authenticated") return;
    fetch("/api/cart").then((r) => r.json()).then((c) => setItems(c?.items || [])).catch(() => setItems([]));
    fetch("/api/account/addresses").then((r) => r.json()).then((list: Address[]) => {
      if (!Array.isArray(list)) return;
      setAddresses(list);
      if (list.length) setAddressId((list.find((a) => a.isDefault) || list[0]).id);
    }).catch(() => {});
    fetch("/api/account/profile").then((r) => r.json()).then((p) => { if (p?.phone) setPhone(p.phone); }).catch(() => {});
  }, [status, router]);

  if (status === "loading" || items === null) {
    return (
      <>
        <TopBar />
        <main className="bg-page min-h-screen"><div className="max-w-[1240px] mx-auto px-4 lg:px-8 pt-8 animate-pulse grid lg:grid-cols-[minmax(0,1fr)_420px] gap-10"><div className="flex flex-col gap-4">{[0, 1, 2].map((i) => <div key={i} className="h-44 rounded-[20px] bg-tint-2" />)}</div><div className="h-96 rounded-[20px] bg-tint-2" /></div></main>
      </>
    );
  }

  if (items.length === 0) {
    return (
      <>
        <TopBar />
        <main className="bg-page min-h-[70vh] grid place-items-center px-4 text-center">
          <div className="flex flex-col items-center gap-3">
            <span className="w-16 h-16 rounded-2xl bg-tint text-primary grid place-items-center"><span className="material-symbols-outlined text-[32px]">shopping_bag</span></span>
            <h1 className="font-display font-extrabold text-3xl">Your cart is empty</h1>
            <p className="text-ink-muted">Add a book to check out.</p>
            <Link href="/books" className="mt-2 h-12 px-5 rounded-xl bg-primary text-white font-semibold inline-flex items-center">Browse books</Link>
          </div>
        </main>
      </>
    );
  }

  const printed = items.filter((i) => i.variant.format === "HARDCOPY");
  const hasPrinted = printed.length > 0;
  const printedSubtotal = printed.reduce((s, i) => s + i.variant.price * i.quantity, 0);
  const subtotal = items.reduce((s, i) => s + i.variant.price * i.quantity, 0);
  const shipping = deliveryFee(printedSubtotal, hasPrinted, fee, freeDeliveryFrom);
  const total = subtotal + shipping;
  const count = items.reduce((n, i) => n + i.quantity, 0);
  const money = (n: number) => formatPrice(toCurrencyPrice(n, 0, currency, usdRate), currency);
  const payLabel = `Pay ${money(total)}`;

  async function pay(e?: React.FormEvent) {
    e?.preventDefault();
    setError("");
    const body: Record<string, string> = { phone };
    if (hasPrinted) {
      if (addressId !== "new") body.shippingAddressId = addressId;
      else {
        if (!street.trim() || !city.trim() || !state) { setError("Add your street, city and state so we can deliver your printed copy."); return; }
        Object.assign(body, { street: street.trim(), city: city.trim(), state });
      }
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error || "We couldn't start your payment. Please try again."); setSubmitting(false); return; }
      if (data.authorization_url) window.location.href = data.authorization_url;
      else { setError("We couldn't reach Paystack. Please try again."); setSubmitting(false); }
    } catch {
      setError("We couldn't start your payment. Check your connection and try again.");
      setSubmitting(false);
    }
  }

  const itemList = (
    <ul className="flex flex-col gap-3">
      {items.map((i) => (
        <li key={i.id} className="flex gap-3 items-center">
          {i.variant.book.imageUrl ? <img src={i.variant.book.imageUrl} alt="" className="w-11 aspect-[3/4.2] object-cover rounded-[3px_6px_6px_3px] shrink-0" /> : <span className="w-11 aspect-[3/4.2] rounded bg-tint-2 shrink-0" />}
          <div className="flex-1 min-w-0"><b className="block text-sm leading-[1.3] capitalize line-clamp-2">{i.variant.book.title.toLowerCase()}</b><span className="text-[13px] text-ink-muted">{formatName(i.variant.format)}{i.quantity > 1 ? ` × ${i.quantity}` : ""}</span></div>
          <b className="text-[14.5px] shrink-0">{formatPrice(toCurrencyPrice(i.variant.price, i.variant.priceUsd || 0, currency, usdRate) * i.quantity, currency)}</b>
        </li>
      ))}
    </ul>
  );

  const errorBox = error && <p role="alert" className="flex gap-2.5 items-start rounded-xl bg-blush text-secondary px-3.5 py-3 text-sm"><span className="material-symbols-outlined text-[20px]">error</span>{error}</p>;

  return (
    <>
      <TopBar />
      <main className="bg-page text-ink">
        {/* Mobile summary toggle */}
        <button type="button" onClick={() => setSummaryOpen((o) => !o)} aria-expanded={summaryOpen} className="lg:hidden w-full flex items-center justify-between px-4 py-3.5 bg-tint-2 text-left">
          <span className="inline-flex items-center gap-2 font-semibold text-primary"><span className="material-symbols-outlined text-[20px]">shopping_bag</span>{summaryOpen ? "Hide" : "Show"} order summary<span className="material-symbols-outlined text-[20px]">{summaryOpen ? "expand_less" : "expand_more"}</span></span>
          <b>{money(total)}</b>
        </button>
        {summaryOpen && <div className="lg:hidden bg-tint-2 px-4 pb-5 flex flex-col gap-4 border-b border-line">{itemList}<OrderTotals subtotal={subtotal} shipping={shipping} hasPrinted={hasPrinted} count={count} /></div>}

        <div className="max-w-[1240px] mx-auto px-4 lg:px-8 pt-5 lg:pt-8 pb-8 lg:pb-24">
          <Link href="/cart" className="hidden lg:inline-flex items-center gap-1.5 text-[14.5px] font-semibold text-primary mb-5"><span className="material-symbols-outlined text-[20px]">arrow_back</span>Back to cart</Link>
          <h1 className="font-display font-extrabold text-[30px] lg:text-[40px] leading-[1.06] tracking-[-0.02em] mb-4 lg:mb-5">Checkout</h1>

          <div className="grid lg:grid-cols-[minmax(0,1fr)_420px] gap-4 lg:gap-10 items-start">
            <form onSubmit={pay} className="flex flex-col gap-4" noValidate>
              <Step n={1} title="Contact">
                <div className="flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl bg-tint-2 text-[14.5px]">
                  <span className="min-w-0 truncate">Signed in as <b>{session?.user?.email}</b></span>
                </div>
                <div>
                  <label htmlFor="phone" className="block mb-1.5 text-sm font-semibold">Phone number</label>
                  <input id="phone" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+234 800 000 0000" className={inputCls} />
                  <p className="mt-1.5 text-[13px] text-ink-muted">{hasPrinted ? "For delivery updates on your printed copy." : "Optional. In case we need to reach you about your order."}</p>
                </div>
              </Step>

              {hasPrinted && (
                <Step n={2} title="Delivery address">
                  <p className="text-[14.5px] text-ink-muted">Your order includes a printed copy, so we need a delivery address.{items.length > printed.length && " Softcopies go straight to your library."}</p>
                  <div className="flex flex-col gap-3">
                    {addresses.map((a) => (
                      <Choice key={a.id} name="address" checked={addressId === a.id} onChange={() => setAddressId(a.id)} title={a.label || "Address"} sub={`${a.street}, ${a.city}, ${a.state}`} />
                    ))}
                    <div className={`rounded-[14px] p-4 ${addressId === "new" ? "border-2 border-primary bg-page" : "border border-dashed border-lilac"}`}>
                      <label className="flex items-center gap-2 font-semibold text-primary cursor-pointer">
                        <input type="radio" name="address" checked={addressId === "new"} onChange={() => setAddressId("new")} className="sr-only" />
                        <span className="material-symbols-outlined text-[20px]">{addressId === "new" ? "edit_location_alt" : "add"}</span>
                        {addresses.length ? "Use a new address" : "Delivery address"}
                      </label>
                      {addressId === "new" && (
                        <div className="mt-3.5 flex flex-col gap-3.5">
                          <div>
                            <label htmlFor="street" className="block mb-1.5 text-sm font-semibold">Street address</label>
                            <input id="street" autoComplete="street-address" value={street} onChange={(e) => setStreet(e.target.value)} placeholder="House number and street" className={inputCls} />
                          </div>
                          <div className="grid sm:grid-cols-2 gap-3.5">
                            <div>
                              <label htmlFor="city" className="block mb-1.5 text-sm font-semibold">City</label>
                              <input id="city" autoComplete="address-level2" value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Ikeja" className={inputCls} />
                            </div>
                            <div>
                              <label htmlFor="state" className="block mb-1.5 text-sm font-semibold">State</label>
                              <div className="relative">
                                <select id="state" value={state} onChange={(e) => setState(e.target.value)} className={`${inputCls} appearance-none pr-10 ${state ? "" : "text-[#8a86a3]"}`}>
                                  <option value="">Choose a state</option>
                                  {NIGERIAN_STATES.map((s) => <option key={s} value={s} className="text-ink">{s}</option>)}
                                </select>
                                <span className="material-symbols-outlined absolute right-3 top-3 text-ink-muted pointer-events-none">expand_more</span>
                              </div>
                            </div>
                          </div>
                          <p className="text-[13px] text-ink-muted">We&apos;ll save this address to your account for next time.</p>
                        </div>
                      )}
                    </div>
                  </div>
                </Step>
              )}

              <Step n={hasPrinted ? 3 : 2} title="Payment">
                <div className="flex gap-3.5 items-center p-4 rounded-[14px] border-2 border-primary bg-page">
                  <span className="w-11 h-11 rounded-xl bg-tint text-primary grid place-items-center shrink-0"><span className="material-symbols-outlined text-[22px]">credit_card</span></span>
                  <div><b className="block text-[15px]">Pay with Paystack</b><span className="text-[13.5px] text-ink-muted">Card, bank transfer or USSD, in naira or dollars</span></div>
                </div>
                <p className="text-[13.5px] text-ink-muted">You&apos;ll finish paying on Paystack&apos;s secure page, then come straight back here.</p>
                <div className="lg:hidden">{errorBox}</div>
              </Step>
              <button type="submit" className="sr-only">{payLabel}</button>
            </form>

            <aside className="hidden lg:block sticky top-6">
              <div className="bg-white border border-line rounded-[20px] p-[26px] flex flex-col gap-4">
                <h2 className="font-display font-bold text-[21px]">Order summary</h2>
                {itemList}
                <div className="h-px bg-line" />
                <OrderTotals subtotal={subtotal} shipping={shipping} hasPrinted={hasPrinted} count={count} />
                {errorBox}
                <button type="button" onClick={() => pay()} disabled={submitting} className="h-[54px] rounded-xl bg-primary text-white font-semibold text-[15.5px] flex items-center justify-center gap-2 hover:bg-[#25168a] disabled:opacity-60">
                  <span className="material-symbols-outlined text-[20px]">lock</span>{submitting ? "Opening Paystack…" : payLabel}
                </button>
                <p className="text-[13px] text-ink-muted text-center flex items-center justify-center gap-1.5"><span className="material-symbols-outlined text-[16px]">verified_user</span>Secure payment by Paystack</p>
              </div>
              <p className="mt-3.5 text-[12.5px] text-ink-muted text-center">By paying you agree to our <Link href="/terms-of-service" className="text-primary">Terms of Service</Link> and <Link href="/returns" className="text-primary">Returns policy</Link>.</p>
            </aside>
          </div>
        </div>

        <div className="lg:hidden sticky bottom-0 z-40 bg-white border-t border-line px-4 pt-3 pb-4">
          <button type="button" onClick={() => pay()} disabled={submitting} className="w-full h-[52px] rounded-xl bg-primary text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-60">
            <span className="material-symbols-outlined text-[20px]">lock</span>{submitting ? "Opening Paystack…" : payLabel}
          </button>
          <p className="mt-2 text-xs text-ink-muted text-center">Secure payment by Paystack</p>
        </div>
      </main>
    </>
  );
}
