"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import Link from "next/link";

interface OrderItem {
  id: string; title: string; price: number; quantity: number; format: string; fulfillmentStatus: string;
  book: { slug: string; imageUrl: string };
}
interface Order {
  id: string; orderNumber: string; email: string; total: number;
  items: OrderItem[];
  shippingAddress: { street: string; city: string; state: string } | null;
}

type State =
  | { kind: "verifying" }
  | { kind: "success"; order: Order | null; orderNumber?: string }
  | { kind: "failed"; orderNumber?: string; reason: string };

const WHATSAPP = "https://wa.me/2348135672235";

function Cover({ src }: { src?: string }) {
  return src
    ? <img src={src} alt="" className="w-[46px] aspect-[3/4.2] object-cover rounded-[3px_6px_6px_3px] shrink-0" />
    : <span className="w-[46px] aspect-[3/4.2] rounded bg-tint-2 shrink-0" />;
}

function Verifying() {
  return (
    <div className="flex flex-col items-center text-center gap-3 py-16" role="status">
      <span className="material-symbols-outlined text-[44px] text-primary animate-spin">progress_activity</span>
      <h1 className="font-display font-extrabold text-[28px] lg:text-[34px] tracking-[-0.02em]">Confirming your payment…</h1>
      <p className="text-ink-muted">This only takes a moment. Please don&apos;t close this page.</p>
    </div>
  );
}

function Success({ order, orderNumber, name }: { order: Order | null; orderNumber?: string; name?: string }) {
  const soft = order?.items.filter((i) => i.format !== "HARDCOPY") || [];
  const printed = order?.items.filter((i) => i.format === "HARDCOPY") || [];
  const a = order?.shippingAddress;
  const first = name?.split(" ")[0];
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col items-start sm:items-center sm:text-center gap-3">
        <span className="w-16 h-16 rounded-[18px] bg-[#e3f5ec] text-[#127a4a] grid place-items-center"><span className="material-symbols-outlined text-[34px]">check_circle</span></span>
        <h1 className="font-display font-extrabold text-[30px] lg:text-[34px] leading-[1.08] tracking-[-0.02em]">{first ? `Thank you, ${first}. ` : "Thank you. "}Your order is confirmed.</h1>
        <p className="text-[15.5px] text-ink-muted">
          {(order?.orderNumber || orderNumber) && <>Order <b className="text-ink">{order?.orderNumber || orderNumber}</b> · </>}
          We sent a receipt to {order?.email || "your email"}.
        </p>
      </div>

      {soft.length > 0 && (
        <section className="bg-white border border-line rounded-[20px] p-5 lg:p-[22px]">
          <h2 className="flex items-center gap-2.5 font-bold text-[17px] mb-1.5"><span className="material-symbols-outlined text-[22px] text-primary">download</span>Ready to read now</h2>
          <ul>
            {soft.map((i) => (
              <li key={i.id} className="flex gap-3.5 items-center py-3.5 border-t border-line first:border-t-0">
                <Cover src={i.book?.imageUrl} />
                <div className="flex-1 min-w-0"><b className="block text-[15px] capitalize line-clamp-2">{i.title.toLowerCase()}</b><span className="text-[13px] text-ink-muted">Softcopy · PDF</span></div>
                {i.fulfillmentStatus === "DOWNLOADABLE"
                  ? <a href={`/api/download/${i.id}`} className="h-[42px] px-3.5 rounded-xl border border-line bg-white font-semibold text-sm inline-flex items-center gap-1.5 hover:border-primary"><span className="material-symbols-outlined text-[20px]">download</span><span className="hidden sm:inline">Download</span><span className="sm:hidden">PDF</span></a>
                  : <span className="text-[13px] text-ink-muted">Preparing…</span>}
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-[13.5px] text-ink-muted">These are also saved in your account, so you can download them again any time.</p>
        </section>
      )}

      {printed.length > 0 && (
        <section className="bg-white border border-line rounded-[20px] p-5 lg:p-[22px] flex flex-col gap-3">
          <h2 className="flex items-center gap-2.5 font-bold text-[17px]"><span className="material-symbols-outlined text-[22px] text-primary">local_shipping</span>On its way to you</h2>
          {printed.map((i) => (
            <div key={i.id} className="flex gap-3.5 items-center">
              <Cover src={i.book?.imageUrl} />
              <div className="flex-1 min-w-0"><b className="block text-[15px] capitalize">{i.title.toLowerCase()}{i.quantity > 1 ? ` × ${i.quantity}` : ""}</b>{a && <span className="text-[13px] text-ink-muted">Printed · delivering to {a.street}, {a.city}, {a.state}</span>}</div>
            </div>
          ))}
          <p className="text-[13.5px] text-ink-muted">We&apos;ll email you when it ships. Delivery usually takes 1–7 business days depending on your state.</p>
        </section>
      )}

      <div className="flex flex-col sm:flex-row sm:justify-center gap-2.5">
        <Link href={order ? `/account/orders/${order.id}` : "/account/orders"} className="h-[50px] px-5 rounded-xl bg-primary text-white font-semibold inline-flex items-center justify-center hover:bg-[#25168a]">View my order</Link>
        <Link href="/books" className="h-[50px] px-5 rounded-xl border border-line bg-white font-semibold inline-flex items-center justify-center hover:border-primary/50">Continue shopping</Link>
      </div>
    </div>
  );
}

function Failed({ orderNumber, reason }: { orderNumber?: string; reason: string }) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col items-center text-center gap-3">
        <span className="w-16 h-16 rounded-[18px] bg-blush text-secondary grid place-items-center"><span className="material-symbols-outlined text-[34px]">error</span></span>
        <h1 className="font-display font-extrabold text-[30px] lg:text-[34px] leading-[1.08] tracking-[-0.02em]">Your payment didn&apos;t go through</h1>
        <p className="text-[15.5px] lg:text-base text-ink-muted max-w-[46ch]">{reason}</p>
      </div>
      <div className="flex flex-col sm:flex-row sm:justify-center gap-2.5">
        <Link href="/checkout" className="h-[50px] px-5 rounded-xl bg-primary text-white font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#25168a]"><span className="material-symbols-outlined text-[20px]">refresh</span>Try again</Link>
        <Link href="/cart" className="h-[50px] px-5 rounded-xl border border-line bg-white font-semibold inline-flex items-center justify-center hover:border-primary/50">Back to cart</Link>
      </div>
      <div className="bg-white border border-line rounded-[20px] p-5 lg:p-[22px] flex gap-3.5 items-start">
        <span className="material-symbols-outlined text-[24px] text-primary">help</span>
        <div>
          <b className="block text-[15.5px]">Money left your account?</b>
          <p className="text-[14.5px] text-ink-muted">Sometimes a bank confirms late. Send us {orderNumber ? <>your order number <b className="text-ink">{orderNumber}</b></> : "your payment details"} and we&apos;ll sort it out quickly.</p>
          <div className="flex flex-wrap gap-x-[18px] gap-y-1 mt-2.5 text-[14.5px] font-semibold">
            <a href={WHATSAPP} target="_blank" rel="noopener noreferrer" className="text-primary">WhatsApp us</a>
            <a href="mailto:info@kairosbookshop.org" className="text-primary">info@kairosbookshop.org</a>
          </div>
        </div>
      </div>
    </div>
  );
}

function CallbackInner() {
  const searchParams = useSearchParams();
  const { data: session } = useSession();
  const reference = searchParams.get("reference") || searchParams.get("trxref") || "";
  const [state, setState] = useState<State>(reference ? { kind: "verifying" } : { kind: "failed", reason: "We couldn't find a payment to confirm. If you were charged, contact us and we'll help." });

  useEffect(() => {
    if (!reference) return;
    let cancelled = false;
    fetch("/api/checkout/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reference }) })
      .then((r) => r.json())
      .then(async (data) => {
        if (cancelled) return;
        if (!data.verified) {
          const reason = data.status === "abandoned"
            ? "You left Paystack before paying. Your cart is just as you left it."
            : "Your cart is just as you left it. You can try again, or choose a different card or bank transfer on Paystack.";
          setState({ kind: "failed", orderNumber: data.orderNumber, reason });
          return;
        }
        const order = data.orderId ? await fetch(`/api/orders/${data.orderId}`).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null;
        if (!cancelled) setState({ kind: "success", order, orderNumber: data.orderNumber });
      })
      .catch(() => { if (!cancelled) setState({ kind: "failed", reason: "We couldn't confirm your payment just now. If you were charged, contact us with your payment details and we'll sort it out." }); });
    return () => { cancelled = true; };
  }, [reference]);

  return (
    <main className="bg-page text-ink">
      <div className="max-w-[640px] mx-auto px-4 lg:px-8 pt-7 lg:pt-14 pb-16 lg:pb-24">
        {state.kind === "verifying" && <Verifying />}
        {state.kind === "success" && <Success order={state.order} orderNumber={state.orderNumber} name={session?.user?.name || undefined} />}
        {state.kind === "failed" && <Failed orderNumber={state.orderNumber} reason={state.reason} />}
      </div>
    </main>
  );
}

export default function CheckoutCallbackPage() {
  return (
    <Suspense fallback={<main className="bg-page"><div className="max-w-[640px] mx-auto px-4"><Verifying /></div></main>}>
      <CallbackInner />
    </Suspense>
  );
}
