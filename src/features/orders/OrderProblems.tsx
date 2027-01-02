import { ClaimForm } from "./ClaimForm";
import { count } from "@/lib/count";
import { CLAIM_KIND, CLAIM_STATUS } from "@/features/shop/claims";
import { dayClock } from "@/lib/clock";

export interface CustomerClaim { number: string; kind: string; status: string; pieces: number; resolution: string | null; created_at: string; tracking: string | null }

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
              <p><strong>Report {c.number}</strong>: {CLAIM_KIND[c.kind] ?? c.kind}{c.pieces > 0 ? `, ${count(c.pieces, "piece")}` : ""}. <span className="font-semibold">{CLAIM_STATUS[c.status] ?? c.status}.</span></p>
              {c.resolution && <p className="text-sm mt-1">{c.resolution}</p>}
              {c.tracking && <p className="text-sm mt-1">Reprint tracking: {c.tracking}</p>}
              <p className="text-sm text-brand-black/70 mt-1">Sent {dayClock(c.created_at)}</p>
            </li>
          ))}
        </ul>
      )}
      {canReport && <>
        <p className="font-body mb-4">If a print is off, something arrived damaged or pieces are missing, tell us here with a photo. We reply within one business day, and a print problem on our side is reprinted at no cost to you.</p>
        <ClaimForm order={order} sizes={sizes} />
      </>}
    </section>
  );
}
