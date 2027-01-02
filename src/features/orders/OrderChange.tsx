"use client";

import { withPostal } from "@/lib/postal";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { longDay } from "@/lib/clock";
import type { ShippingAddress } from "@/types/database";
import { changePrice, lastWords, type ChangeLine, type ChangeView } from "./change-words";
import { post } from "./order-call";

const field = "h-11 px-3 border border-brand-grey-dark bg-white font-body text-base focus:outline-none focus:border-brand-black";
const red = "h-11 px-5 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-xs hover:bg-brand-red-dark disabled:opacity-60";
const plain = "h-11 px-5 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs hover:border-brand-red hover:text-brand-red disabled:opacity-60";
const wait = "One moment: this is still working.";

/** A change to a confirmed order: answer the one we asked, take back your own, or ask for other sizes, another address or day. The price is
 *  worked out on the server and shown before anything is sent; the order itself changes only when the other side accepts. */
export function OrderChange({ token, view, lines, address, provinces }: { token: string; view: ChangeView; lines: ChangeLine[]; address: ShippingAddress; provinces: Array<{ code: string; name: string }> }) {
  const router = useRouter();
  const [f, setF] = useState<Record<string, string>>(() => ({ ...Object.fromEntries(lines.flatMap((l, i) => (l.offered.length ? l.offered.map((s) => [`s_${i}_${s}`, String(l.sizes[s] ?? "")]) : [[`q_${i}`, String(l.quantity)]]))),
    line1: address.line1, line2: address.line2 ?? "", city: address.city, province: address.province, postal_code: address.postal_code, needed_by: "", note: "" }));
  const [busy, setBusy] = useState(""), [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null), [price, setPrice] = useState<{ said: string[]; text: string } | null>(null), [why, setWhy] = useState(false), [reason, setReason] = useState("");
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => { setF({ ...f, [k]: e.target.value }); if (k !== "note") setPrice(null); };
  async function send(what: string, extra: Record<string, string> = {}) {
    setBusy(what); setMsg(null);
    const r = await post<{ said: string[] }>("/api/order/change", { token, step: what, ...(what === "price" || what === "ask" ? f : {}), ...extra });
    setBusy("");
    if (r.ok && what === "price") { setPrice({ said: r.said ?? [], text: r.message ?? "" }); return; }
    setMsg({ ok: r.ok, text: r.message ?? "That did not go through. Try again." });
    if (r.ok) { setWhy(false); setPrice(null); router.refresh(); }
  }
  const o = view.open, off = { disabled: !!busy, title: busy ? wait : undefined };
  if (!o && view.stop && !view.last && !msg) return null;
  return (
    <section id="change" aria-labelledby="change-h" data-testid="order-change" className={`mt-10 p-5 font-body scroll-mt-24 ${o?.asked_by === "staff" ? "border-2 border-brand-black" : "border border-brand-grey-dark"}`}>
      <h2 id="change-h" className="font-display text-2xl tracking-widest mb-2">{o ? (o.asked_by === "staff" ? "We suggest a change" : "Your change waits for our answer") : "Change this order"}</h2>
      {o ? <>
        <ul className="list-disc pl-5 mb-2">{o.lines.map((l) => <li key={l} className="break-words">{l}</li>)}</ul>
        {o.note && <p className="mb-2 whitespace-pre-line break-words">{o.note}</p>}
        <p className="mb-2 font-semibold">{changePrice(o)}</p>
        <p className="mb-4 text-sm text-brand-black/70">{o.asked_by === "staff" ? `Accept or decline it by ${longDay(o.until)}. Until then your order stays as it is.` : "We answer by email. Your order stays as it is until then."}</p>
        {o.asked_by === "staff" ? <div className="flex flex-wrap gap-3">
          <button type="button" data-bm="primary" {...off} className={red} onClick={() => void send("accept", { change: o.id })}>{busy === "accept" ? "Saving" : "Accept the change"}</button>
          {!why && <button type="button" data-bm="sm" {...off} className={plain} onClick={() => setWhy(true)}>Decline</button>}
          {why && <div className="basis-full flex flex-wrap items-end gap-3"><label className="text-sm flex-1 basis-64">Tell us why (optional)<br /><input className={`${field} w-full`} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
            <button type="button" data-bm="sm" {...off} className={plain} onClick={() => void send("decline", { change: o.id, reason })}>{busy === "decline" ? "Saving" : "Decline the change"}</button></div>}
        </div> : <button type="button" data-bm="sm" {...off} className={plain} onClick={() => void send("withdraw", { change: o.id })}>{busy === "withdraw" ? "Saving" : "Take it back"}</button>}
      </> : <>
        {view.last && <p className="mb-3 text-sm break-words" data-testid="last-change">{lastWords(view.last)}</p>}
        {view.stop ? <p className="text-sm">{view.stop}</p> : <details>
          <summary className="cursor-pointer min-h-11 flex items-center underline">Other sizes, another address or day</summary>
          <form noValidate className="flex flex-col gap-5 pt-2" onSubmit={(e) => { e.preventDefault(); void send(price ? "ask" : "price"); }}>
            {view.pieces_stop ? <p className="text-sm">{view.pieces_stop}</p> : lines.map((l, i) => <fieldset key={l.item}><legend className="font-semibold mb-2">{l.name}{l.color ? `, ${l.color}` : ""}</legend>
              <div className="flex flex-wrap gap-3">{(l.offered.length ? l.offered.map((s) => [`s_${i}_${s}`, s] as const) : [[`q_${i}`, "Pieces"] as const]).map(([k, label]) => <label key={k} className="text-sm">{label}<br /><input className={`${field} w-20`} inputMode="numeric" autoComplete="off" maxLength={5} value={f[k]} onChange={set(k)} /></label>)}</div></fieldset>)}
            <fieldset><legend className="font-semibold mb-2">Ship to</legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="text-sm">Street address<br /><input className={`${field} w-full`} autoComplete="address-line1" maxLength={200} value={f.line1} onChange={set("line1")} /></label>
                <label className="text-sm">Unit or suite (optional)<br /><input className={`${field} w-full`} autoComplete="address-line2" maxLength={200} value={f.line2} onChange={set("line2")} /></label>
                <label className="text-sm">Postal code<br /><input className={`${field} w-full`} autoComplete="postal-code" maxLength={10} value={f.postal_code} onChange={(e) => { setF({ ...f, ...withPostal({ postal_code: f.postal_code!, province: f.province!, city: f.city! }, e.target.value) }); setPrice(null); }} /></label>
                <label className="text-sm">City<br /><input className={`${field} w-full`} autoComplete="address-level2" maxLength={100} value={f.city} onChange={set("city")} /></label>
                <label className="text-sm">Province<br /><select className={`${field} w-full`} autoComplete="address-level1" value={f.province} onChange={set("province")}>{provinces.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}</select></label>
                <label className="text-sm">I need it by (leave empty to keep the day)<br /><input type="date" className={`${field} w-full min-w-0`} value={f.needed_by} onChange={set("needed_by")} /></label>
              </div></fieldset>
            <label className="text-sm">Anything we should know (optional)<br /><textarea className={`${field} w-full h-20 py-2`} maxLength={1000} value={f.note} onChange={set("note")} /></label>
            {price && <div role="status" data-testid="change-price" className="bg-brand-grey p-4"><ul className="list-disc pl-5">{price.said.map((s) => <li key={s} className="break-words">{s}</li>)}</ul><p className="font-semibold mt-2">{price.text}</p></div>}
            <div className="flex flex-wrap items-center gap-3">
              {/* its own button for each step: one that was just switched off and on again can lose the next press */}
              <button key={price ? "ask" : "price"} type="submit" data-bm="primary" {...off} className={red}>{busy ? "One moment" : price ? "Ask for this change" : "See the new price"}</button>
              <p className="text-sm text-brand-black/70 flex-1 basis-56">{price ? "We look at it and answer by email. Nothing is charged now." : "Nothing is sent yet."}</p>
            </div>
          </form>
        </details>}
      </>}
      {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-3 text-sm ${msg.ok ? "text-green-800" : "text-brand-red"}`}>{msg.text}</p>}
    </section>
  );
}
