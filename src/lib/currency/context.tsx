"use client";

import { createContext, useContext, useState, useEffect, useCallback } from "react";

type Currency = "CAD" | "USD";

const FALLBACK_RATE = 0.73;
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
  const [rate, setRate] = useState<number>(FALLBACK_RATE);

  // Restore persisted currency preference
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

  // Fetch live CAD→USD rate (already includes 2.5% fee markup from API)
  useEffect(() => {
    fetch("/api/exchange-rate")
      .then((res) => {
        if (!res.ok) throw new Error("Failed to fetch exchange rate");
        return res.json();
      })
      .then((data: { rate: number }) => {
        if (typeof data.rate === "number" && !isNaN(data.rate)) {
          setRate(data.rate);
        }
      })
      .catch(() => {
        // Keep fallback rate on error
      });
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
      const usdAmount = amount * rate;
      return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        currencyDisplay: "narrowSymbol",
      }).format(usdAmount);
    },
    [currency, rate]
  );

  return (
    <CurrencyCtx.Provider value={{ currency, rate, toggleCurrency, formatPrice }}>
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
