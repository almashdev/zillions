"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useCartItems, useCartStore, type CartItem } from "@/lib/cart/cartStore";
import { post } from "@/features/orders/order-call";

const field = "mt-1 w-full h-11 px-3 border border-brand-grey-dark bg-white text-base";

/** The person the cart was sent to: approve it, or say what to change. The maker gets the answer by email. */
export function SharedCartAnswer({ token, owner }: { token: string; owner: string }) {
  const router = useRouter();
  const [f, setF] = useState({ name: "", note: "" }), [busy, setBusy] = useState(""), [msg, setMsg] = useState("");
  async function answer(approve: boolean) {
    if (!f.name.trim()) { setMsg("Type your name."); return; }
    if (!approve && f.note.trim().length < 3) { setMsg("Say what to change in the note."); return; }
    setBusy(approve ? "yes" : "no"); setMsg("");
    const r = await post("/api/cart/decide", { token, approve, ...f });
    setBusy("");
    if (r.ok) router.refresh(); else setMsg(r.message ?? "That did not go through. Try again.");
  }
  const wait = busy ? "One moment: this is still working." : undefined;
  return (
    <section aria-labelledby="ans-h" className="border-2 border-brand-black p-5 mb-8">
      <h2 id="ans-h" className="text-2xl mb-1">Do you approve it?</h2>
      <p className="text-sm mb-4">We email your answer to {owner}. Approving does not place the order or charge anyone.</p>
      <form noValidate onSubmit={(e) => { e.preventDefault(); void answer(true); }} className="flex flex-col gap-3">
        <label>Your name<input name="name" autoComplete="name" maxLength={120} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={field} /></label>
        <label>A note (needed when you ask for a change)<textarea name="note" maxLength={1000} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} className={`${field} h-24 py-2`} /></label>
        {msg && <p role="alert" className="text-brand-red">{msg}</p>}
        <div className="flex flex-wrap gap-3"><button data-bm="primary" disabled={!!busy} title={wait} className="h-12 px-6 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark disabled:opacity-60">{busy === "yes" ? "Sending" : "Approve this cart"}</button>
          <button type="button" disabled={!!busy} title={wait} onClick={() => void answer(false)} className="h-12 px-6 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-sm hover:border-brand-red hover:text-brand-red disabled:opacity-60">{busy === "no" ? "Sending" : "Ask for a change"}</button></div>
      </form>
    </section>
  );
}

/** Put the shared items in this browser's cart. What is already there stays. */
export function TakeCart({ items }: { items: Array<Omit<CartItem, "id">> }) {
  const router = useRouter(), mine = useCartItems(), addItems = useCartStore((s) => s.addItems);
  return (
    <section aria-labelledby="take-h"><h2 id="take-h" className="text-2xl mb-1">Order it</h2>
      <p className="text-sm mb-3">Put these items in your own cart to change them or pay.{mine.length ? ` You already have ${mine.length} ${mine.length === 1 ? "item" : "items"} there; they stay.` : ""}</p>
      <button type="button" data-bm="sm" onClick={() => { addItems(items); router.push("/cart"); }} className="h-12 px-6 bg-brand-black text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red">Put it in my cart</button>
    </section>
  );
}
