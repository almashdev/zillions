import { PostalInput } from "@/features/forms/PostalInput";
import { Act } from "./Act";
import { longDay } from "@/lib/clock";
import type { ShippingAddress } from "@/types/database";
import { ASK_WAYS, changeBy, changePrice, CHANGE_RUSH, lastWords, type ChangeLine, type ChangeView } from "@/features/orders/change-words";

const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";

/** A change to a confirmed order, for the team: answer the one the customer asked, take back ours, or ask for one. Sales, Support and Admin act. */
export function OrderChangeCard({ id, view, lines, address, may, box }: { id: string; view: ChangeView; lines: ChangeLine[]; address: ShippingAddress; may: boolean; box: string }) {
  const o = view.open;
  return (
    <section id="change" className={box} aria-labelledby="h-change" data-testid="staff-change">
      <h2 id="h-change" className="text-xl mb-3">Changes</h2>
      <div className="font-body text-sm flex flex-col gap-3">
        {o ? <>
          <p><strong>{changeBy(o)}</strong></p>
          <ul className="list-disc pl-5">{o.lines.map((l) => <li key={l} className="break-words">{l}</li>)}</ul>
          {o.note && <p className="whitespace-pre-line break-words">{o.note}</p>}
          <p className="font-semibold">{changePrice(o)}</p>
          <p className="text-brand-black/70">It ends on {longDay(o.until)} when nobody answers.</p>
          {may && (o.asked_by === "customer" ? <>
            <Act action="order_change" guide="order-change-accept" label="Accept the change" fields={{ id, change: o.id, do: "accept" }} ask="Change the order like this? The customer gets an email." />
            <Act action="order_change" guide="order-change-decline" label="Decline the change" tone="plain" fields={{ id, change: o.id, do: "decline" }}><label className="basis-full">Why not (the customer reads it)<br /><input name="reason" required minLength={5} maxLength={500} autoComplete="off" className={`${input} w-full`} /></label></Act>
          </> : <Act action="order_change" label="Take it back" tone="plain" fields={{ id, change: o.id, do: "withdraw" }} />)}
        </> : <>
          {view.last && <p className="break-words">{lastWords(view.last)}</p>}
          {view.stop ? <p>{view.stop}</p> : !may ? <p>No change waits for an answer. Sales, Support and Admin ask for one.</p> : <details>
            <summary className="underline cursor-pointer min-h-11 flex items-center">Ask the customer for a change</summary>
            <div className="pt-2"><Act action="order_change" guide="order-change-ask" keep={`change-${id}`} label="Go on" fields={{ id }}>
              {view.pieces_stop ? <p className="basis-full">{view.pieces_stop}</p> : lines.map((l, i) => <fieldset key={l.item} className="basis-full"><legend className="font-semibold mb-1">{l.name}{l.color ? `, ${l.color}` : ""}</legend><div className="flex flex-wrap gap-2">
                {(l.offered.length ? l.offered.map((s) => [`s_${i}_${s}`, s, l.sizes[s] ?? ""] as const) : [[`q_${i}`, "Pieces", l.quantity] as const]).map(([k, label, v]) => <label key={k}>{label}<br /><input name={k} defaultValue={v} inputMode="numeric" autoComplete="off" maxLength={5} className={`${input} w-16`} /></label>)}</div></fieldset>)}
              <label>Street address<br /><input name="line1" defaultValue={address.line1} maxLength={200} autoComplete="off" className={`${input} w-64 max-w-full`} /></label>
              <label>Unit or suite<br /><input name="line2" defaultValue={address.line2 ?? ""} maxLength={200} autoComplete="off" className={`${input} w-32`} /></label>
              <label>Postal code<br /><PostalInput defaultValue={address.postal_code} maxLength={10} autoComplete="off" className={`${input} w-28`} /></label>
              <label>City<br /><input name="city" defaultValue={address.city} maxLength={100} autoComplete="off" className={`${input} w-40`} /></label>
              <label>Province<br /><input name="province" defaultValue={address.province} maxLength={2} autoComplete="off" className={`${input} w-16 uppercase`} /></label>
              <label>Delivered by<br /><input type="date" name="needed_by" className={`${input} w-40`} /></label>
              <label className="basis-full">Message (the customer reads it)<br /><textarea name="note" maxLength={1000} className={`${input} w-full h-20 py-2`} /></label>
              <label>What to do<br /><select name="do" defaultValue="price" className={input}>{ASK_WAYS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
            </Act><p className="mt-3 text-brand-black/70">{CHANGE_RUSH}</p></div>
          </details>}
        </>}
      </div>
    </section>
  );
}
