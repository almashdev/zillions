"use client";

import { useEffect } from "react";
import { useCartStore } from "@/lib/cart/cartStore";
import { ORDERED_KEY } from "@/lib/cart/ordered";

/** Once an order is placed, its items leave the cart of this browser (the order is on the server). Only the items that were
 *  ordered go: opening an old order from an email never empties a new cart. */
export function ClearCart({ token }: { token: string }) {
  const removeItems = useCartStore((s) => s.removeItems);
  useEffect(() => {
    try {
      const o = JSON.parse(localStorage.getItem(ORDERED_KEY) ?? "null") as { token?: string; ids?: string[] } | null;
      if (o?.token !== token || !Array.isArray(o.ids)) return;
      removeItems(o.ids); localStorage.removeItem(ORDERED_KEY); sessionStorage.removeItem("zillions-checkout");
    } catch { /* nothing kept */ }
  }, [removeItems, token]);
  return null;
}
