"use client";

import { AppleRelayNote } from "@almash/kit/forms/relay-note";
import { useState } from "react";
import { useCartItems } from "@/lib/cart/cartStore";
import { botToken } from "@/features/forms/bot-check";
import { post } from "@/features/orders/order-call";
import { ShareLink } from "@/features/ui/CopyLine";

const field = "mt-1 w-full h-11 px-3 border border-brand-grey-dark bg-white font-body text-base";

/** One link that holds this cart: open it on another device, or send it to the person who approves the spending. */
export function ShareCart() {
  const items = useCartItems();
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [msg, setMsg] = useState(""), [link, setLink] = useState("");
  const [f, setF] = useState({ name: "", email: "", note: "" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  async function make(e: React.FormEvent) {
    e.preventDefault();
    if (!f.name.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim())) { setMsg("Enter your name and a valid email address."); return; }
    setBusy(true); setMsg("");
    const r = await post<{ token: string }>("/api/cart/share", { ...f, items, turnstile: await botToken("cart_share") });
    setBusy(false);
    if (r.ok && r.token) setLink(`${window.location.origin}/cart/shared/${r.token}`); else setMsg(r.message ?? "That did not go through. Try again.");
  }
  if (link) return (
    <section aria-labelledby="share-h" className="border border-brand-black p-5 font-body" data-testid="cart-link">
      <h2 id="share-h" className="font-subheading font-semibold uppercase tracking-wide mb-1" role="status">Your cart has a link</h2>
      <p className="text-sm mb-3">Whoever opens it sees the items at today&apos;s prices, and can approve, ask for a change or put the cart in their own browser and pay. We email you the answer. The link works for 90 days.</p>
      <ShareLink url={link} title="A cart to approve" label="Link to this cart" />
      <p className="text-sm mt-3"><button type="button" onClick={() => setLink("")} className="underline min-h-11 hover:text-brand-red">I changed the cart: make a new link</button></p>
    </section>
  );
  return (
    <section aria-labelledby="share-h" className="border border-brand-grey-dark p-5 font-body">
      <h2 id="share-h" className="font-subheading font-semibold uppercase tracking-wide mb-1">Need a yes from someone first?</h2>
      <p className="text-sm">Get a link to this cart. Send it to the person who approves it, or keep it to finish later on any device.</p>
      {!open ? <button type="button" data-bm="sm" onClick={() => setOpen(true)} className="mt-3 h-11 px-5 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs hover:border-brand-red hover:text-brand-red">Save or share this cart</button> : (
        <form onSubmit={(e) => void make(e)} noValidate className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <label>Your name<input name="name" autoComplete="name" maxLength={120} value={f.name} onChange={set("name")} className={field} /></label>
          <div><label>Your email, for the answer<input id="rl-sharecart" name="email" type="email" autoComplete="email" maxLength={200} value={f.email} onChange={set("email")} className={field} /></label><AppleRelayNote inputId="rl-sharecart" className="font-body text-xs text-brand-black/70" /></div>
          <label className="sm:col-span-2">A note they will read (optional)<textarea name="note" maxLength={1000} value={f.note} onChange={set("note")} className={`${field} h-20 py-2`} /></label>
          <div className="sm:col-span-2 flex flex-wrap items-center gap-3"><button data-bm="sm" disabled={busy} title={busy ? "One moment: this is still working." : undefined} className="h-11 px-5 bg-brand-black text-white font-subheading font-semibold uppercase tracking-widest text-xs hover:bg-brand-red disabled:opacity-60">{busy ? "Making the link" : "Make the link"}</button>
            {msg && <p role="alert" className="text-brand-red">{msg}</p>}</div>
        </form>)}
    </section>
  );
}
