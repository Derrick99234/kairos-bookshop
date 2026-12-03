"use client";

import { useState } from "react";
import AccountShell, { EmptyState } from "@/components/account/AccountShell";
import { OrdersList, useOrders } from "@/components/account/orders";
import { orderStatus } from "@/lib/orders";

const TABS = [["all", "All orders"], ["open", "In progress"], ["done", "Completed"]] as const;

export default function OrdersPage() {
  const orders = useOrders();
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("all");
  const shown = orders?.filter((o) => tab === "all" || (tab === "done") === orderStatus(o).done) ?? null;

  return (
    <AccountShell title="Orders" sub="Every order you have placed, newest first.">
      {orders === null ? (
        <div className="h-64 rounded-[20px] bg-tint-2 animate-pulse" />
      ) : orders.length === 0 ? (
        <EmptyState icon="receipt_long" title="No orders yet" text="When you buy a book, your order and its downloads will show up here." action={{ href: "/books", label: "Browse books" }} />
      ) : (
        <div className="flex flex-col gap-5">
          <div role="tablist" className="flex gap-7 border-b border-line overflow-x-auto no-scrollbar">
            {TABS.map(([k, l]) => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                className={`shrink-0 py-3 text-[14.5px] ${tab === k ? "font-semibold text-ink border-b-2 border-primary -mb-px" : "font-medium text-ink-muted"}`}>{l}</button>
            ))}
          </div>
          {shown && shown.length > 0 ? <OrdersList orders={shown} /> : <p className="text-ink-muted py-6">No orders here.</p>}
        </div>
      )}
    </AccountShell>
  );
}
