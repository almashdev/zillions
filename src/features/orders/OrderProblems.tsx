import { PostForm } from "@/features/forms/PostForm";
import { CLAIM_KIND, CLAIM_STATUS } from "@/features/shop/claims";
import { dayClock } from "@/lib/clock";

export interface CustomerClaim { number: string; kind: string; status: string; pieces: number; resolution: string | null; created_at: string; tracking: string | null }
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";

/** On a shipped or delivered order: the customer's reports and, when none is open, the form to report a problem with
 *  photos. The database decides the time limit and when a photo is needed; its answer shows beside the button. */
export function OrderProblems({ order, sizes, claims, canReport }: { order: string; sizes: string[]; claims: CustomerClaim[]; canReport: boolean }) {
  return (
    <section aria-labelledby="problems" className="mt-10 border-t border-brand-grey-dark pt-8">
      <h2 id="problems" className="font-display text-3xl tracking-widest mb-3">Something not right?</h2>
      {claims.length > 0 && (
        <ul className="flex flex-col gap-3 mb-6 font-body">
          {claims.map((c) => (
            <li key={c.number} className="bg-white border border-brand-grey-dark p-4">
              <p><strong>Report {c.number}</strong>: {CLAIM_KIND[c.kind] ?? c.kind}{c.pieces > 0 ? `, ${c.pieces} pieces` : ""}. <span className="font-semibold">{CLAIM_STATUS[c.status] ?? c.status}.</span></p>
              {c.resolution && <p className="text-sm mt-1">{c.resolution}</p>}
              {c.tracking && <p className="text-sm mt-1">Reprint tracking: {c.tracking}</p>}
              <p className="text-sm text-brand-black/70 mt-1">Sent {dayClock(c.created_at)}</p>
            </li>
          ))}
        </ul>
      )}
      {canReport && <>
        <p className="font-body mb-4">If a print is off, something arrived damaged or pieces are missing, tell us here with a photo. We reply within one business day, and a print problem on our side is reprinted at no cost to you.</p>
        <PostForm to="/api/account/claim" label="Send report" fields={{ order }}>
          <label className="font-body text-sm">What went wrong<br /><select name="kind" required className={input} defaultValue=""><option value="" disabled>Choose</option>{Object.entries(CLAIM_KIND).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
          <fieldset className="basis-full font-body text-sm"><legend className="mb-1">Pieces affected, by size (leave empty if it is the whole order)</legend>
            <div className="flex flex-wrap gap-3">{sizes.map((z) => <label key={z} className="flex flex-col">{z}<input name={`size_${z}`} inputMode="numeric" pattern="[0-9]*" className={`${input} w-20`} /></label>)}</div>
          </fieldset>
          <label className="font-body text-sm basis-full">What happened<br /><textarea name="note" required minLength={10} maxLength={2000} className={`${input} w-full h-28 py-2`} /></label>
          <label className="font-body text-sm basis-full">Photos (up to 6, JPEG or PNG; needed for a print problem, damage or a wrong item)<br /><input type="file" name="photos" multiple accept="image/jpeg,image/png" className="mt-1 font-body text-sm" /></label>
        </PostForm>
      </>}
    </section>
  );
}
