import Link from "next/link";
import { Act } from "@/features/staff/Act";
import { Badge, PageHead } from "@/features/staff/kit";
import { needStaff, read, when } from "@/features/staff/need";
import { Listed } from "@almash/kit/list/listed";
import { cad } from "@/features/orders/OrderSummary";

export const metadata = { title: "Evidence" };
interface Row { id: string; shop: string; reason: string; amount_cents: number; taken_cents: number; status: string; evidence_state: string; override_reason: string | null; created_at: string; claim_id: string | null; claim_number: string | null; photos: number;
  notes: Array<{ note: string; at: string; by: string | null }> }
const STATE: Record<string, [string, string]> = { ok: ["ok", "Evidence on file"], blocked: ["error", "Blocked: no photo"], override: ["held", "Let through by an Admin"] };

// Every charge to a print shop with what proves it. Photos from the problem report and the shop's quality check attach
// by themselves. A charge with no photo is not taken from a payout until one is on file, or an Admin gives a reason.
export default async function Evidence() {
  const staff = await needStaff();
  const v = await read<{ rows: Row[] }>(staff, "staff_read", "evidence");
  if (!v) return <PageHead title="Evidence" purpose="This page is for Finance, Support and Admin." />;
  return (
    <>
      <PageHead title="Evidence" purpose="A shop is charged only when a photo proves it. Photo added? Press Check again." />
      {v.rows.length === 0 ? <p className="font-body">No charge to a print shop yet.</p> : (
        <Listed id="evidence" filters={["Status", "Shop"]} by={v.rows.map((c) => ({ Shop: c.shop, Status: STATE[c.evidence_state]?.[1] ?? c.evidence_state, Added: when(c.created_at) }))}><ul className="flex flex-col gap-3" data-testid="evidence">
          {v.rows.map((c) => (
            <li key={c.id} className="bg-white border border-brand-grey-dark p-4 font-body min-w-0" data-state={c.evidence_state}>
              <p className="flex flex-wrap items-center gap-2 mb-1"><Badge s={STATE[c.evidence_state]?.[0] ?? "queued"}>{STATE[c.evidence_state]?.[1] ?? c.evidence_state}</Badge><strong>{cad(c.amount_cents)}</strong><span>{c.shop}</span><span className="text-brand-black/70">{when(c.created_at)}</span></p>
              <p className="mb-1 break-words">{c.reason}</p>
              <p className="text-sm mb-2">{c.photos} {c.photos === 1 ? "photo" : "photos"} on file{c.claim_id ? <>, from problem report <Link href={`/staff/claims/${c.claim_id}`} className="underline hover:text-brand-red">{c.claim_number}</Link></> : ""}. {c.taken_cents > 0 ? `${cad(c.taken_cents)} taken so far.` : "Nothing taken yet."}</p>
              {c.override_reason && <p className="text-sm mb-2">Admin reason: {c.override_reason}</p>}
              {c.notes.map((n, i) => <p key={i} className="text-sm">{when(n.at)}{n.by ? `, ${n.by}` : ""}: {n.note}</p>)}
              {c.status === "open" && (
                <div className="flex flex-wrap gap-3 mt-3">
                  {c.evidence_state === "blocked" && <Act action="fee_evidence_act" label="Check again" fields={{ what: "check", id: c.id }} done="Checked." />}
                  <Act action="fee_evidence_act" label="Add a note" tone="plain" fields={{ what: "note", id: c.id }} done="Note added."><input name="note" aria-label="Note on the evidence" placeholder="What was agreed, and with whom" required minLength={10} className="h-11 px-3 border border-brand-grey-dark bg-white w-72 max-w-full" /></Act>
                  {c.evidence_state === "blocked" && staff.role === "admin" && <Act action="fee_evidence_act" label="Let it through" tone="plain" fields={{ what: "override", id: c.id }} done="Let through."><input name="note" aria-label="Reason to let it through without a photo" placeholder="Reason (Admin)" required minLength={10} className="h-11 px-3 border border-brand-grey-dark bg-white w-72 max-w-full" /></Act>}
                </div>
              )}
            </li>
          ))}
        </ul></Listed>
      )}
    </>
  );
}
