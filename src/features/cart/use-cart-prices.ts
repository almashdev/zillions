"use client";

import { useEffect, useMemo, useState } from "react";
import { useCartItems, useCartStore, type PricedLine } from "@/lib/cart/cartStore";
import { post } from "@/features/orders/order-call";

export interface CartTotals { subtotal_cents: number; discount_cents: number; shipping_cents: number; tax_cents: number; tax_rate_bps: number; total_cents: number }
interface Answer { totals: CartTotals; lines: PricedLine[]; offered: string[][]; hexes?: Array<string | null> }

/** Prices the browser's cart on the server, again on every change of what was chosen, and puts today's prices in the cart: a
 *  price kept in the browser for a week is never what checkout surprises the buyer with. */
export function useCartPrices(): { totals: CartTotals | null; offered: Record<string, string[]>; hexes: Record<string, string | null>; problem: string | null } {
  const items = useCartItems(), setPrices = useCartStore((s) => s.setPrices);
  const [state, setState] = useState<{ totals: CartTotals | null; offered: Record<string, string[]>; hexes: Record<string, string | null>; problem: string | null }>({ totals: null, offered: {}, hexes: {}, problem: null });
  // only what was chosen, never the prices: taking the new prices must not ask again
  const chosen = useMemo(() => JSON.stringify(items.map((i) => [i.id, i.productId, i.color, i.sizeBreakdown, i.printMethod, i.locations, i.specs, i.speedTier])), [items]);
  useEffect(() => {
    if (items.length === 0) return;
    let live = true;
    const t = setTimeout(() => void post<Answer>("/api/checkout/quote", { items, province: "ON" }).then((r) => {
      if (!live) return;
      if (!r.ok || !r.lines || !r.totals) { setState((s) => ({ ...s, totals: null, problem: r.message ?? "We could not work out the price. Try again in a minute." })); return; }
      setPrices(items.map((i) => i.id), r.lines);
      setState({ totals: r.totals, offered: Object.fromEntries(items.map((i, n) => [i.id, r.offered?.[n] ?? []])), hexes: Object.fromEntries(items.map((i, n) => [i.id, r.hexes?.[n] ?? null])), problem: null });
    }), 250);
    return () => { live = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- items is read through its chosen parts
  }, [chosen, setPrices]);
  return state;
}
