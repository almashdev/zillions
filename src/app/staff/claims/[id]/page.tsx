import Link from "next/link";
import { notFound } from "next/navigation";
import { Act } from "@/features/staff/Act";
import { Card, Kv } from "@/features/staff/kit";
import { Live } from "@/features/staff/Live";
import { needStaff, read, when, whenEnd } from "@/features/staff/need";
import { cad } from "@/features/orders/OrderSummary";
import { CLAIM_FAULT, CLAIM_KIND, CLAIM_STATUS } from "@/features/shop/claims";

export const metadata = { title: "Problem report" };
interface Claim {
  id: string; number: string; kind: string; status: string; note: string; sizes: Record<string, number>; pieces: number; fault: string | null; resolution: string | null; refund_cents: number;
  shop_charge_cents: number; order_id: string; order_number: string; order_status: string; customer_name: string; left_to_refund_cents: number; job_id: string | null; job_number: string | null;
  shop_id: string | null; shop_name: string | null; reprint_job_id: string | null; reprint_number: string | null; decided_by_name: string | null; decided_at: string | null; created_at: string;
  photos: Array<{ id: string }>; shops: Array<{ id: string; name: string }>; sizes_ordered: Record<string, number>;
}
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";

// One problem report: the customer's words and photos, the job it is about, and the three ways to answer it. The
// database refuses anything out of turn and writes every decision to the audit log.
export default async function ClaimPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const staff = await needStaff();
  const c = /^[0-9a-f-]{36}$/.test(id) ? await read<Claim>(staff, "staff_read", "claim", { id }) : null;
  if (!c) notFound();
  const may = staff.role === "admin" || staff.role === "support" || staff.role === "production";
  const faults = <label className="font-body text-sm">Whose fault<br /><select name="fault" required className={input} defaultValue=""><option value="" disabled>Choose</option>{Object.entries(CLAIM_FAULT).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>;
  return (
    <>
      <Live topics={["claims"]} />
      <p className="font-body text-sm mb-3"><Link href="/staff/claims" className="underline">All problems</Link></p>
      <p className="label-red mb-1">{CLAIM_STATUS[c.status] ?? c.status}</p>
      <h1 className="font-display text-4xl tracking-widest mb-2">Report {c.number}</h1>
      <p className="font-body text-sm mb-6">{CLAIM_KIND[c.kind] ?? c.kind} on order <Link className="underline" href={`/staff/orders/${c.order_id}`}>{c.order_number}</Link> for {c.customer_name}, sent {whenEnd(c.created_at)}</p>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 flex flex-col gap-6">
          <Card title="What the customer says">
            <p className="font-body whitespace-pre-line">{c.note}</p>
            <Kv rows={[["Pieces", c.pieces > 0 ? Object.entries(c.sizes).map(([s, q]) => `${s} ${q}`).join(", ") : "Not given (the whole line)"], ["Ordered", Object.entries(c.sizes_ordered).map(([s, q]) => `${s} ${q}`).join(", ")],
              ["Job", c.job_id ? <Link className="underline" href={`/staff/fulfilment/${c.job_id}`}>{c.job_number}</Link> : "None"], ["Print shop", c.shop_id ? <Link className="underline" href={`/staff/print-shops/${c.shop_id}`}>{c.shop_name}</Link> : "None"]]} />
            {c.photos.length > 0 ? <p className="font-body text-sm mt-3 flex flex-wrap gap-3">{c.photos.map((p, i) => <a key={p.id} className="underline" href={`/staff/claims/${c.id}/photo/${p.id}`} target="_blank" rel="noopener">Photo {i + 1}</a>)}</p> : <p className="font-body text-sm mt-3">No photos.</p>}
            {c.job_id && <p className="font-body text-sm mt-3">Compare with the shop&apos;s quality check photos on the <Link className="underline" href={`/staff/fulfilment/${c.job_id}`}>job page</Link>.</p>}
          </Card>
          {c.status !== "open" && (
            <Card title="Decision">
              <Kv rows={[["Outcome", CLAIM_STATUS[c.status] ?? c.status], ["Fault", c.fault ? CLAIM_FAULT[c.fault] ?? c.fault : ""], ["Answer to the customer", c.resolution ?? ""],
                ...(c.reprint_job_id ? [["Reprint", <Link key="r" className="underline" href={`/staff/fulfilment/${c.reprint_job_id}`}>{c.reprint_number}</Link>] as [string, React.ReactNode]] : []),
                ...(c.refund_cents > 0 ? [["Refund", cad(c.refund_cents)] as [string, string]] : []), ...(c.shop_charge_cents > 0 ? [["Charged to the shop", cad(c.shop_charge_cents)] as [string, string]] : []),
                ["By", `${c.decided_by_name ?? ""}${c.decided_at ? `, ${when(c.decided_at)}` : ""}`]]} />
            </Card>
          )}
        </div>
        <aside className="flex flex-col gap-6">
          {may && c.status === "open" && <>
            <Card title="Reprint" tone="next">
              <p className="font-body text-sm mb-3">The pieces reported are reprinted and shipped to the customer at no cost to them. When the shop is at fault, it reprints at no charge and pays the blanks at cost.</p>
              <Act action="claim_act" label="Reprint" fields={{ id: c.id, do: "reprint" }} done="Reprint sent to the shop.">
                {faults}
                <label className="font-body text-sm">Shop<br /><select name="shop_id" className={input} defaultValue=""><option value="">Same shop if active</option>{c.shops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
                <label className="font-body text-sm basis-full">Note to the customer (optional)<br /><input name="note" className={`${input} w-full`} maxLength={2000} /></label>
              </Act>
            </Card>
            <Card title="Refund">
              <p className="font-body text-sm mb-3">Up to {cad(c.left_to_refund_cents)}. Finance gets a To-do to send it; the report closes when the refund is recorded.</p>
              <Act action="claim_act" label="Approve refund" tone="plain" fields={{ id: c.id, do: "refund" }} done="Approved. Finance has the To-do.">
                {faults}
                <label className="font-body text-sm">Amount ($)<br /><input name="amount" inputMode="decimal" placeholder={(c.left_to_refund_cents / 100).toFixed(2)} required className={input} /></label>
                <label className="font-body text-sm basis-full">Note to the customer (optional)<br /><input name="note" className={`${input} w-full`} maxLength={2000} /></label>
              </Act>
            </Card>
            <Card title="Answer without a change">
              <Act action="claim_act" label="Send the answer" tone="plain" fields={{ id: c.id, do: "decline" }} done="Sent to the customer.">
                <label className="font-body text-sm basis-full">The reason, in a kind sentence the customer reads<br /><textarea name="note" required minLength={10} maxLength={2000} className={`${input} w-full h-24 py-2`} /></label>
              </Act>
            </Card>
          </>}
          {may && ["reprinting", "reprint_shipped", "refund_pending"].includes(c.status) && (
            <Card title="Close it"><Act action="claim_act" label="Mark resolved" tone="plain" fields={{ id: c.id, do: "resolve" }} done="Resolved."><input name="note" aria-label="What was done" placeholder="What was done" className={input} /></Act></Card>
          )}
          {may && <Card title="Note on the order"><Act action="claim_act" label="Add note" tone="plain" fields={{ id: c.id, do: "note" }} done="Noted."><input name="note" aria-label="Note" className={input} maxLength={1000} /></Act></Card>}
        </aside>
      </div>
    </>
  );
}
