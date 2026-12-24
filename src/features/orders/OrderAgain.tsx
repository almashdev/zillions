"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCartStore, type CartItem } from "@/lib/cart/cartStore";
import { post } from "./order-call";

/** Puts the items of an old order in the cart, with the same choices and artwork; the cart shows today's prices. */
export function OrderAgain({ token }: { token: string }) {
  const router = useRouter();
  const addItems = useCartStore((s) => s.addItems);
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState(""), [done, setDone] = useState(false);
  async function go() {
    setBusy(true); setMsg("");
    const r = await post<{ items: Array<Omit<CartItem, "id">>; left_out: number }>("/api/order/again", { token });
    if (!r.ok || !r.items) { setBusy(false); setMsg(r.message ?? "That did not go through. Try again."); return; }
    addItems(r.items);
    if (r.left_out) { setBusy(false); setMsg(`${r.left_out === 1 ? "1 item is" : `${r.left_out} items are`} not in our catalogue, so ask us for a quote for that. The rest is in your cart.`); setDone(true); return; }
    router.push("/cart");
  }
  return (
    <span className="inline-flex flex-col gap-1">
      <button type="button" data-bm="sm" onClick={() => void go()} disabled={busy} title={busy ? "One moment: this is still working." : undefined} className="h-11 px-5 bg-brand-black text-white font-subheading font-semibold uppercase tracking-widest text-xs hover:bg-brand-red disabled:opacity-60">{busy ? "Adding" : "Order again"}</button>
      {msg && <span role="alert" className="font-body text-sm text-brand-red">{msg}{done && <> <Link href="/cart" className="underline">Open your cart</Link></>}</span>}
    </span>
  );
}
