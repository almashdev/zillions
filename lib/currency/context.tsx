"use client";

import { createContext, useContext, useState, useEffect, useCallback } from "react";

type Currency = "CAD" | "USD";

const CAD_TO_USD_RATE = 0.73;
const STORAGE_KEY = "zillions_currency";

interface CurrencyContextValue {
  currency: Currency;
  rate: number;
  toggleCurrency: () => void;
  formatPrice: (amount: number) => string;
}

const CurrencyCtx = createContext<CurrencyContextValue | null>(null);

export function CurrencyProvider({ children }: { children: React.ReactNode }) {
  const [currency, setCurrency] = useState<Currency>("CAD");

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored === "CAD" || stored === "USD") {
        setCurrency(stored);
      }
    } catch {
      // localStorage unavailable; use default
    }
  }, []);

  const toggleCurrency = useCallback(() => {
    setCurrency((prev) => {
      const next: Currency = prev === "CAD" ? "USD" : "CAD";
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // localStorage unavailable
      }
      return next;
    });
  }, []);

  const formatPrice = useCallback(
    (amount: number): string => {
      if (currency === "CAD") {
        return new Intl.NumberFormat("en-CA", {
          style: "currency",
          currency: "CAD",
          currencyDisplay: "narrowSymbol",
        }).format(amount);
      }
      const usdAmount = amount * CAD_TO_USD_RATE;
      return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        currencyDisplay: "narrowSymbol",
      }).format(usdAmount);
    },
    [currency]
  );

  return (
    <CurrencyCtx.Provider value={{ currency, rate: CAD_TO_USD_RATE, toggleCurrency, formatPrice }}>
      {children}
    </CurrencyCtx.Provider>
  );
}

export function useCurrency(): CurrencyContextValue {
  const ctx = useContext(CurrencyCtx);
  if (!ctx) {
    throw new Error("useCurrency must be used inside CurrencyProvider");
  }
  return ctx;
}
