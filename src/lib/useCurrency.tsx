"use client";

import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import type { Currency } from "./price";
import { DELIVERY_FEE, FREE_DELIVERY_FROM } from "./delivery";

interface CurrencyContextType {
  currency: Currency;
  setCurrency: (c: Currency) => void;
  toggleCurrency: () => void;
  usdRate: number;
  /** Delivery fee for printed copies, from Admin → Settings. */
  deliveryFee: number;
  /** Printed-copy subtotal that makes delivery free; 0 = never free. */
  freeDeliveryFrom: number;
}

const DEFAULT_RATE = 1500;

const CurrencyContext = createContext<CurrencyContextType>({
  currency: "NGN",
  setCurrency: () => {},
  toggleCurrency: () => {},
  usdRate: DEFAULT_RATE,
  deliveryFee: DELIVERY_FEE,
  freeDeliveryFrom: FREE_DELIVERY_FROM,
});

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const [currency, setCurrency] = useState<Currency>("NGN");
  const [usdRate, setUsdRate] = useState(DEFAULT_RATE);
  const [delivery, setDelivery] = useState({ deliveryFee: DELIVERY_FEE, freeDeliveryFrom: FREE_DELIVERY_FROM });
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem("kairos_currency") as Currency | null;
    if (stored === "NGN" || stored === "USD") setCurrency(stored);
    setMounted(true);

    // Public endpoint: the admin settings route is admin-only, so customers never got the real rate from it.
    fetch("/api/store-settings")
      .then((r) => r.json())
      .then((d) => {
        if (d?.usdRate > 0) setUsdRate(d.usdRate);
        if (typeof d?.deliveryFee === "number") setDelivery({ deliveryFee: d.deliveryFee, freeDeliveryFrom: d.freeDeliveryFrom ?? 0 });
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (mounted) localStorage.setItem("kairos_currency", currency);
  }, [currency, mounted]);

  function toggleCurrency() {
    setCurrency((c) => (c === "NGN" ? "USD" : "NGN"));
  }

  return (
    <CurrencyContext.Provider value={{ currency, setCurrency, toggleCurrency, usdRate, ...delivery }}>
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency() {
  return useContext(CurrencyContext);
}
