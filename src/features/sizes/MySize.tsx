"use client";

import { useEffect, useState } from "react";
import { post } from "@/features/orders/order-call";

interface List { sizes: string[]; open: boolean; mine: { name: string; size: string; quantity: number } | null }
const KEY = "zillions-size-key";
/** This browser's own key: it lets a person change their own answer, and only theirs. */
function newKey(): string { return [...crypto.getRandomValues(new Uint8Array(16))].map((n) => n.toString(16).padStart(2, "0")).join(""); } // randomUUID is missing in older browsers
function myKey(): string {
  try { const k = localStorage.getItem(KEY); if (k) return k; const n = newKey(); localStorage.setItem(KEY, n); return n; } catch { return newKey(); }
}

export function MySize({ token, first }: { token: string; first: List }) {
  const [list, setList] = useState(first), [key, setKey] = useState("");
  const [f, setF] = useState({ name: "", size: "", quantity: "1" });
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState(""), [editing, setEditing] = useState(false);
  const take = (l: List) => { setList(l); if (l.mine) setF({ name: l.mine.name, size: l.mine.size, quantity: String(l.mine.quantity) }); };
  useEffect(() => { const k = myKey(); setKey(k); void post<{ list: List }>("/api/sizes/view", { token, key: k }).then((r) => { if (r.ok && r.list?.mine) take(r.list); }); }, [token]);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!f.name.trim()) { setMsg("Type your name."); return; }
    if (!f.size) { setMsg("Choose a size."); return; }
    setBusy(true); setMsg("");
    const r = await post<{ list: List }>("/api/sizes/answer", { token, key, name: f.name, size: f.size, quantity: Number(f.quantity) || 1 });
    setBusy(false);
    if (r.ok && r.list) { take(r.list); setEditing(false); } else setMsg(r.message ?? "That did not go through. Try again.");
  }
  if (list.mine && !editing) return (
    <div className="border-2 border-brand-black p-5" role="status">
      <p className="font-subheading font-semibold uppercase tracking-wide text-xl mb-1">Got it, {list.mine.name}</p>
      <p>You are down for {list.mine.quantity === 1 ? "one" : list.mine.quantity} in size <strong>{list.mine.size}</strong>.{list.open ? "" : " The list is closed now."}</p>
      {list.open && <button type="button" onClick={() => setEditing(true)} className="mt-3 min-h-11 underline hover:text-brand-red">Change my size</button>}
    </div>
  );
  if (!list.open) return <p role="status" className="border border-brand-grey-dark p-5">This list is closed. Ask the person who sent you the link.</p>;
  return (
    <form onSubmit={(e) => void send(e)} noValidate className="flex flex-col gap-5">
      <label>Your name<input name="name" autoComplete="name" maxLength={80} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className="mt-1 w-full h-12 px-3 border border-brand-grey-dark bg-white text-base" /></label>
      <fieldset><legend className="mb-2">Your size</legend>
        <div className="flex flex-wrap gap-2">{list.sizes.map((z) => (
          <label key={z} className="cursor-pointer"><input type="radio" name="size" value={z} checked={f.size === z} onChange={() => setF({ ...f, size: z })} className="peer sr-only" />
            <span className="min-w-14 h-12 px-3 grid place-items-center border border-brand-black font-subheading font-semibold peer-checked:bg-brand-black peer-checked:text-white peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-red">{z}</span></label>))}</div>
      </fieldset>
      <label>How many<input name="quantity" inputMode="numeric" value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value.replace(/\D/g, "").slice(0, 2) })} className="mt-1 block w-24 h-12 px-3 border border-brand-grey-dark bg-white text-base" /></label>
      {msg && <p role="alert" className="text-brand-red">{msg}</p>}
      <div><button data-bm="primary" disabled={busy || !key} title={busy ? "One moment: this is still working." : !key ? "One moment: the page is loading." : undefined} className="h-12 px-8 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark disabled:opacity-60">{busy ? "Saving" : "Save my size"}</button></div>
      <p className="text-sm text-brand-black/70">Only the person who sent you this link sees your name.</p>
    </form>
  );
}
