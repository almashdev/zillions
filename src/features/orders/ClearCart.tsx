"use client";

import { useEffect } from "react";
import { useCartStore } from "@/lib/cart/cartStore";

/** After a paid order the cart of this browser is emptied (the order is on the server). */
export function ClearCart() {
  const clear = useCartStore((s) => s.clearCart);
  useEffect(() => { clear(); try { sessionStorage.removeItem("zillions-checkout"); } catch { /* nothing kept */ } }, [clear]);
  return null;
}
