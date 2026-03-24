"use client";

import { useCurrency } from "@/lib/currency/context";

export function PriceDisplay({
  amountCAD,
  className,
}: {
  amountCAD: number;
  className?: string;
}) {
  const { formatPrice } = useCurrency();
  return <span className={className}>{formatPrice(amountCAD)}</span>;
}
