"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCartStore, type CartItem } from "@/lib/cart/cartStore";
import { post } from "@/features/orders/order-call";
import { ShareLink } from "@/features/ui/CopyLine";
import { longDay } from "@/lib/clock";
import { sizeText } from "@/lib/sizes";
import type { ManagedList } from "@/server/sizes";

const input = "mt-1 h-11 px-3 border border-brand-grey-dark bg-white text-base", plain = "h-11 px-4 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs hover:border-brand-red hover:text-brand-red disabled:opacity-60";

export function SizeManager({ token, first, share }: { token: string; first: ManagedList; share: string }) {
  const router = useRouter();
  const [l, setL] = useState(first), [busy, setBusy] = useState(""), [msg, setMsg] = useState("");
  const [add, setAdd] = useState({ name: "", size: "", quantity: "1" });
  // the list grows while the organizer watches: read it again every 30 seconds while the page is on screen and the list is open
  useEffect(() => {
    if (!l.open) return;
    const t = setInterval(() => { if (document.visibilityState === "visible") void post<{ list: ManagedList }>("/api/sizes/manage", { token }).then((r) => { if (r.ok && r.list) setL(r.list); }); }, 30_000);
    return () => clearInterval(t);
  }, [l.open, token]);
  async function run(what: string, p: Record<string, unknown> = {}): Promise<ManagedList | null> {
    setBusy(what); setMsg("");
    const r = await post<{ list: ManagedList }>(`/api/sizes/${what}`, { token, ...p });
    setBusy("");
    if (r.ok && r.list) { setL(r.list); return r.list; }
    setMsg(r.message ?? "That did not go through. Try again."); return null;
  }
  async function use() {
    const done = await run("use");
    if (!done?.used_sizes || !done.cart_line) return;
    const { id, ...line } = done.cart_line as unknown as CartItem, cart = useCartStore.getState();
    if (cart.items.some((i) => i.id === id && i.productId === line.productId)) cart.setSizes(id, done.used_sizes);
    else cart.addItem({ ...line, sizeBreakdown: done.used_sizes, quantity: done.pieces, lineTotal: line.unitPrice * done.pieces + line.setupFees, sizeList: token });
    router.push("/cart");
  }
  const off = l.target !== null && l.pieces !== l.target;
  return (
    <div className="flex flex-col gap-8">
      {l.used_at && l.used_sizes && <p role="status" className="border-2 border-brand-black p-4">{l.quote_token ? "These sizes are on your quote" : "These sizes are in your cart"}: <strong>{sizeText(l.used_sizes)}</strong>. {l.quote_token ? <Link href={`/q/${l.quote_token}`} className="underline hover:text-brand-red">Back to your quote</Link> : <Link href="/cart" className="underline hover:text-brand-red">Open your cart</Link>}</p>}
      {l.open && <section aria-labelledby="send-h"><h2 id="send-h" className="text-2xl mb-2">Send this to your team</h2>
        <ShareLink url={share} title={`Pick your size: ${l.title}`} label="Team link" />
        <form onSubmit={(e) => { e.preventDefault(); void run("last_day", { closes_on: new FormData(e.currentTarget).get("closes_on") }); }} className="mt-4 flex flex-wrap items-end gap-3 text-sm">
          <label>Last day to answer (optional)<input type="date" name="closes_on" defaultValue={l.closes_on ?? ""} className={`${input} block`} /></label><button data-bm="sm" disabled={!!busy} title={busy ? "One moment: this is still working." : undefined} className={plain}>Save the day</button>
          {l.closes_on && <span className="py-3">Open until {longDay(l.closes_on)}.</span>}</form></section>}
      <section aria-labelledby="count-h">
        <h2 id="count-h" className="text-2xl mb-2">{l.pieces} {l.pieces === 1 ? "piece" : "pieces"}{l.target ? ` of ${l.target}` : ""}, {l.answers.length} {l.answers.length === 1 ? "person" : "people"}</h2>
        <ul className="grid grid-cols-4 sm:grid-cols-8 gap-2 mb-4" aria-label="Pieces by size">{l.sizes.map((z) => <li key={z} className={`border p-2 text-center ${l.counts[z] ? "border-brand-black" : "border-brand-grey-dark text-brand-black/70"}`}><span className="block font-subheading text-xs font-semibold">{z}</span><span className="text-xl font-semibold">{l.counts[z] ?? 0}</span></li>)}</ul>
        {msg && <p role="alert" className="text-brand-red mb-3">{msg}</p>}
        {!l.used_at || l.open ? <>
          {l.target !== null && off && l.pieces > 0 && <p className="text-sm mb-3">Your quote is for {l.target} pieces. {l.pieces < l.target ? `${l.target - l.pieces} more to go.` : `Take off ${l.pieces - l.target}, or reply to our email and we change the quote.`}</p>}
          <div className="flex flex-wrap gap-3"><button type="button" data-bm="primary" onClick={() => void use()} disabled={!!busy || l.pieces === 0 || off} title={busy ? "One moment: this is still working." : l.pieces === 0 ? "Nobody has added a size yet." : off ? "The pieces do not match your quote yet." : undefined} className="h-12 px-6 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark disabled:opacity-60">{busy === "use" ? "Saving" : l.quote_token ? "Use these sizes on my quote" : "Put these sizes in my cart"}</button>
            {l.open ? <button type="button" onClick={() => void run("close")} disabled={!!busy} title={busy ? "One moment: this is still working." : undefined} className={`${plain} h-12`}>Close the list</button> : null}</div></> : null}
        {!l.open && <button type="button" data-bm="sm" onClick={() => void run("open")} disabled={!!busy} title={busy ? "One moment: this is still working." : undefined} className={`${plain} mt-3`}>Open the list again</button>}
      </section>
      <section aria-labelledby="who-h"><h2 id="who-h" className="text-2xl mb-2">Who answered</h2>
        {l.answers.length === 0 ? <p>Nobody yet. Names show here as people answer.</p> : (
          <ul className="border border-brand-grey-dark divide-y divide-brand-grey-dark">{l.answers.map((a) => <li key={a.id} className="px-3 py-1 flex items-center justify-between gap-3"><span className="min-w-0 break-words">{a.name}</span><span className="flex items-center gap-3 whitespace-nowrap">{a.quantity > 1 ? `${a.quantity} x ` : ""}{a.size}
            {l.open && <button type="button" disabled={!!busy} title={busy ? "One moment: this is still working." : undefined} onClick={() => void run("remove", { id: a.id })} className="h-11 px-2 underline text-sm hover:text-brand-red">Remove<span className="sr-only"> {a.name}</span></button>}</span></li>)}</ul>)}
        {l.status === "open" && <form onSubmit={(e) => { e.preventDefault(); void run("add", { ...add, quantity: Number(add.quantity) || 1 }).then((r) => { if (r) setAdd({ name: "", size: "", quantity: "1" }); }); }} className="mt-4 flex flex-wrap items-end gap-3 text-sm" aria-label="Add a person yourself">
          <label className="basis-40 flex-1">Add a person<input value={add.name} maxLength={80} onChange={(e) => setAdd({ ...add, name: e.target.value })} className={`${input} w-full`} /></label>
          <label>Size<select value={add.size} onChange={(e) => setAdd({ ...add, size: e.target.value })} className={`${input} block`}><option value="">Choose</option>{l.sizes.map((z) => <option key={z}>{z}</option>)}</select></label>
          <label>Pieces<input inputMode="numeric" value={add.quantity} onChange={(e) => setAdd({ ...add, quantity: e.target.value.replace(/\D/g, "").slice(0, 2) })} className={`${input} block w-20`} /></label>
          <button data-bm="sm" disabled={!!busy} title={busy ? "One moment: this is still working." : undefined} className={plain}>Add</button></form>}
      </section>
      <p className="text-sm text-brand-black/70">Keep this page&apos;s address to yourself: it opens the names and the buttons. Send your team only the team link above. The list is deleted 180 days after its last change.</p>
    </div>
  );
}
