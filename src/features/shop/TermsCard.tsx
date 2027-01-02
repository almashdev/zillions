import Link from "next/link";
import { Card, Kv } from "@/features/staff/kit";
import { when } from "@/features/staff/need";
import { longDay } from "@/lib/clock";
import type { ShopAgreement, ShopFees } from "@/server/fulfilment";

/** On the staff page of a print shop: what it signed, what waits to be signed, and the fees that count for it (0234). */
export function TermsCard({ s, role }: { s: { id: string; agreement: ShopAgreement; fees: ShopFees }; role: string }) {
  return (
    <Card title="Agreement and fees" id="agreement">
      {s.agreement.waiting && <p className="font-body text-sm mb-3"><strong>{s.agreement.waiting.late ? `Version ${s.agreement.waiting.version} was due on ${longDay(s.agreement.waiting.sign_by)}.` : `Asked to sign version ${s.agreement.waiting.version} by ${longDay(s.agreement.waiting.sign_by)}.`}</strong> {s.agreement.waiting.reminders > 0 ? `${s.agreement.waiting.reminders} ${s.agreement.waiting.reminders === 1 ? "reminder" : "reminders"} sent. ` : ""}What they signed before holds.</p>}
      <Kv rows={[["Signed", s.agreement.signed ? `Version ${s.agreement.signed.version}, ${when(s.agreement.signed.at)}` : "Not yet"], ["Signed by", s.agreement.signed?.name ?? null], ["Payout", `${s.fees.payout_days} ${s.fees.payout_days === 1 ? "day" : "days"} after a job ships`], ["Store fee", s.fees.platform_fee === null ? null : `${s.fees.platform_fee}%`]]} />
      {s.fees.changes.map((c) => <p key={c.what} className="font-body text-sm mt-3">{c.what === "platform_fee" ? "Store fee" : "Payout"}: {c.was} to {c.value} from {longDay(c.starts_on)}. They are told.</p>)}
      {role !== "sales" && role !== "support" && s.agreement.signed?.document_id && <p className="font-body text-sm mt-3"><a className="underline" href={`/staff/print-shops/${s.id}/agreement`} target="_blank" rel="noopener">See the signed copy</a></p>}
      {role === "admin" && <p className="font-body text-sm mt-3"><Link href="/admin/agreements" className="underline">Change the text or a fee</Link></p>}
    </Card>
  );
}
