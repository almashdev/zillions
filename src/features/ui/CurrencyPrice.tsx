"use client";

import { useCurrency } from "@/lib/currency/context";

interface CurrencyPriceProps {
  amount: number;
  className?: string;
}

export function CurrencyPrice({ amount, className }: CurrencyPriceProps) {
  const { formatPrice } = useCurrency();
  return <span className={className}>{formatPrice(amount)}</span>;
}
