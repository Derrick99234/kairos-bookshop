"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import AccountShell from "@/components/account/AccountShell";
import { LibraryTile, OrdersList, libraryFrom, useOrders } from "@/components/account/orders";

interface Address { street: string; city: string; isDefault: boolean }

function SectionHead({ title, right }: { title: string; right?: React.ReactNode }) {
  return <div className="flex justify-between items-baseline gap-4 mb-4"><h2 className="font-display font-bold text-[21px] lg:text-2xl">{title}</h2>{right}</div>;
}

export default function AccountOverview() {
  const { data: session, status } = useSession();
  const orders = useOrders();
  const [savedCount, setSavedCount] = useState<number | null>(null);
  const [address, setAddress] = useState<Address | null | undefined>(undefined);

  useEffect(() => {
    if (status !== "authenticated") return;
    fetch("/api/wishlist").then((r) => r.json()).then((d) => setSavedCount(Array.isArray(d) ? d.length : 0)).catch(() => setSavedCount(0));
    fetch("/api/account/addresses").then((r) => r.json()).then((d: Address[]) => setAddress(Array.isArray(d) ? d.find((a) => a.isDefault) || d[0] || null : null)).catch(() => setAddress(null));
  }, [status]);

  const first = session?.user?.name?.split(" ")[0];
  const library = orders ? libraryFrom(orders) : null;

  return (
    <AccountShell title={first ? `Welcome back, ${first}` : "Welcome back"} sub="Download your books, follow your orders and manage your details.">
      <div className="flex flex-col gap-10">
        <section>
          <SectionHead title="Your library" right={library && library.length > 0 && <span className="text-sm text-ink-muted">{library.length} {library.length === 1 ? "softcopy" : "softcopies"}</span>} />
          {library === null ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-4 animate-pulse">{[0, 1, 2, 3].map((i) => <div key={i} className="h-60 rounded-[14px] bg-tint-2" />)}</div>
          ) : library.length === 0 ? (
            <div className="bg-white border border-line rounded-[20px] p-6 flex flex-col sm:flex-row sm:items-center gap-4">
              <span className="w-12 h-12 rounded-xl bg-tint text-primary grid place-items-center shrink-0"><span className="material-symbols-outlined">menu_book</span></span>
              <div className="flex-1"><b className="block">No softcopies yet</b><span className="text-sm text-ink-muted">Softcopies you buy appear here, ready to download on any device.</span></div>
              <Link href="/books" className="h-11 px-4 rounded-xl bg-primary text-white font-semibold inline-flex items-center justify-center">Browse books</Link>
            </div>
          ) : (
            <div className="flex sm:grid sm:grid-cols-3 xl:grid-cols-4 gap-3.5 sm:gap-[18px] overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0">
              {library.map((i) => <div key={i.id} className="shrink-0 w-[150px] sm:w-auto"><LibraryTile item={i} /></div>)}
            </div>
          )}
        </section>

        <section>
          <SectionHead title="Recent orders" right={orders && orders.length > 0 && <Link href="/account/orders" className="font-semibold text-[15px] text-primary">All orders</Link>} />
          {orders === null ? <div className="h-40 rounded-[20px] bg-tint-2 animate-pulse" />
            : orders.length === 0 ? <p className="text-ink-muted">You haven&apos;t placed an order yet.</p>
            : <OrdersList orders={orders.slice(0, 3)} />}
        </section>

        <section className="grid sm:grid-cols-2 gap-4">
          <Link href="/account/wishlist" className="bg-white border border-line rounded-[20px] p-[22px] flex flex-col gap-3.5 hover:border-primary/40 transition-colors">
            <span className="flex justify-between"><span className="w-11 h-11 rounded-xl bg-tint text-primary grid place-items-center"><span className="material-symbols-outlined text-[22px]">favorite</span></span><span className="material-symbols-outlined text-ink-muted">arrow_forward</span></span>
            <span><b className="block text-base">Saved books</b><span className="text-sm text-ink-muted">{savedCount === null ? "…" : savedCount === 0 ? "Nothing saved yet" : `${savedCount} ${savedCount === 1 ? "book" : "books"} saved for later`}</span></span>
          </Link>
          <Link href="/account/addresses" className="bg-white border border-line rounded-[20px] p-[22px] flex flex-col gap-3.5 hover:border-primary/40 transition-colors">
            <span className="flex justify-between"><span className="w-11 h-11 rounded-xl bg-tint text-primary grid place-items-center"><span className="material-symbols-outlined text-[22px]">location_on</span></span><span className="material-symbols-outlined text-ink-muted">arrow_forward</span></span>
            <span><b className="block text-base">Delivery address</b><span className="text-sm text-ink-muted line-clamp-1">{address === undefined ? "…" : address ? `${address.street}, ${address.city}` : "Add an address for printed copies"}</span></span>
          </Link>
        </section>
      </div>
    </AccountShell>
  );
}
