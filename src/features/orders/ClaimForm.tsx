'use client';

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MultiPhoto } from "@almash/kit/uploads/picker";
import { useUploads } from "@almash/kit/uploads";
import { CLAIM_KIND } from "@/features/shop/claims";
import { sendClaim, uploads } from "@/features/uploads/queue";

const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";

/** The report of a problem. Its photos leave as soon as they are chosen; the report goes when they are all there, also when the
 *  customer has moved on. The database decides the time limit and when a photo is needed. */
export function ClaimForm({ order, sizes }: { order: string; sizes: string[] }) {
  const router = useRouter(), group = `claim:${order}`;
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useUploads(uploads);
  const waiting = uploads.finishes.some((f) => f.group === group);
  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget, fields = [...new FormData(form).entries()].flatMap(([k, v]): Array<[string, string]> => (typeof v === "string" ? [[k, v]] : []));
    setMsg(null);
    if (uploads.unsent(group)) {
      if (!uploads.finishWhenSent({ group, kind: "claim", args: { fields }, label: `Report for order ${order}`, href: `/account/orders/${order}` })) setMsg({ ok: false, text: uploads.words.signIn });
      return;
    }
    setBusy(true);
    try { const r = await sendClaim({ fields }, uploads.results(group), crypto.randomUUID()); uploads.clear(group); setMsg({ ok: true, text: String(r.message) }); form.reset(); router.refresh(); }
    catch (x) { setMsg({ ok: false, text: x instanceof Error && x.message.includes(" ") && x.name !== "TypeError" ? x.message : "That did not go through. Check your connection and try again." }); }
    setBusy(false);
  }
  const label = busy ? "Sending" : "Send report";
  return (
    <>
      {waiting && <p role="status" className="font-body border-l-4 border-brand-red bg-brand-grey px-3 py-2">Your report goes to us when its photos arrive. You can carry on or leave this page.</p>}
      <form onSubmit={send} hidden={waiting} className={waiting ? "hidden" : "flex flex-wrap items-end gap-3"}>
        <input type="hidden" name="order" value={order} />
        <label className="font-body text-sm">What went wrong<br /><select name="kind" required className={input} defaultValue=""><option value="" disabled>Choose</option>{Object.entries(CLAIM_KIND).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
        <fieldset className="basis-full font-body text-sm"><legend className="mb-1">Pieces affected, by size (leave empty if it is the whole order)</legend>
          <div className="flex flex-wrap gap-3">{sizes.map((z) => <label key={z} className="flex flex-col">{z}<input name={`size_${z}`} inputMode="numeric" pattern="[0-9]*" className={`${input} w-20`} /></label>)}</div>
        </fieldset>
        <label className="font-body text-sm basis-full">What happened<br /><textarea name="note" required minLength={10} maxLength={2000} className={`${input} w-full h-28 py-2`} /></label>
        <div className="font-body text-sm basis-full"><MultiPhoto box={uploads} group={group} sender="claim" args={{ order }} label="Photos" hint="Up to 6. Needed for a print problem, damage or a wrong item. Choose several at once." max={6} maxMb={15} testId="claim-photos" /></div>
        <button data-bm="sm" disabled={busy} title={busy ? "One moment: this is still working." : undefined} className="h-11 px-4 font-subheading font-semibold uppercase tracking-widest text-xs disabled:opacity-60 bg-brand-red text-white hover:bg-brand-red-dark">{label}</button>
        {msg && <p role={msg.ok ? "status" : "alert"} className={`font-body text-sm basis-full ${msg.ok ? "text-green-800" : "text-brand-red"}`}>{msg.text}</p>}
      </form>
    </>
  );
}
