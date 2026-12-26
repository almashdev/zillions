import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Badge, Card, Kv } from "@/features/staff/kit";
import { cad } from "@/features/orders/OrderSummary";
import { JOB_ISSUE, SHOP_JOB_STATUS, METHOD, PO_STATUS, SHOP_NEXT, canPrint, isSourcing, shopIssue } from "@/features/shop/labels";
import { ShopAct } from "@/features/shop/ShopAct";
import { QcCard } from "@/features/shop/QcCard";
import { shopJob } from "@/server/fulfilment";
import { currentCustomer } from "@/server/session";
import { dayClock, longDay } from "@/lib/clock";
import { lineFiles } from "@/lib/editor/sides";

export const metadata = { title: "Job" };
export const dynamic = "force-dynamic";
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";
const ISSUES = ["misprint", "late", "damaged", "blanks_short", "other"];

// One job for the shop: what to print, the blanks on the way, the approved artwork once the customer signed it, where to
// ship it, and the next step. A Zillions order never shows its retail price here.
export default async function ShopJobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await currentCustomer();
  if (!me) redirect(`/account/login?next=/shop/jobs/${id}`);
  const j = await shopJob(me.id, id);
  if (!j) notFound();
  const next = SHOP_NEXT[j.status];
  const done = ["shipped", "delivered", "cancelled"].includes(j.status);
  const photos = j.qc?.enabled ? j.qc.shots.filter((s) => s.before === next?.to && !s.photo_id).map((s) => s.label) : [];
  const t = j.ship_to;
  return (
    <>
      <p className="font-body text-sm mb-3"><Link href="/shop" className="underline">All jobs</Link></p>
      <p className="label-red mb-1">{SHOP_JOB_STATUS[j.status] ?? j.status}{canPrint(j) && j.status !== "printing" ? ", ready to print" : ""}</p>
      <h1 className="font-display text-4xl tracking-widest mb-2">{j.reprint ? "Reprint" : "Job"} {j.number}</h1>
      <p className="font-body mb-6">{j.item}</p>
      {/* density-allow: most cards show only at their own step of the job, so a page holds five or six */}
      {j.issue && !isSourcing(j.issue) && <Card title={shopIssue(j.issue)} tone="warn"><p className="font-body text-sm">{j.issue_note} Our production team is on it.</p></Card>}
      {!done && next && (
        <Card title="Next step" tone="next">
          {photos.length > 0 && <p className="font-body text-sm mb-3">First add {photos.join(" and ")}, under Quality check below.</p>}
          {next.to === "printing" && !j.ready_to_print ? <p className="font-body text-sm">The customer still has to approve the artwork. The files show here then, and you can start printing.</p> : <ShopAct id={j.id} number={j.number} step={next.to} label={next.label}>
            {next.to === "printed" && j.qc?.enabled && !j.qc.checked_at && <fieldset className="basis-full font-body text-sm flex flex-col gap-2"><legend className="font-semibold mb-1">Quality check</legend>
              {j.qc.checks.map((c) => <label key={c.code} className="flex gap-2 items-start"><input type="checkbox" name="checks" value={c.code} className="mt-1" />{c.label.charAt(0).toUpperCase() + c.label.slice(1)}</label>)}</fieldset>}
            {next.to === "shipped" && <><label className="font-body text-sm">Carrier<br /><input name="carrier" required className={input} /></label><label className="font-body text-sm">Tracking number<br /><input name="tracking" required className={input} /></label></>}
          </ShopAct>}
        </Card>
      )}
      {j.status === "shipped" && <Card title="Delivered?"><ShopAct id={j.id} number={j.number} step="delivered" label="Mark delivered" tone="plain" /></Card>}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-4">
        <div className="lg:col-span-2 flex flex-col gap-6">
          <Card title="What to print">
            <Kv rows={[["Product", [j.product_name, j.color].filter(Boolean).join(", ")], ["Method", METHOD[j.print_method] ?? j.print_method], ["Locations", j.locations.map((l) => l.replace(/_/g, " ")).join(", ")],
              ["Sizes", j.sizes.map((z) => `${z.size} ${z.qty}`).join(", ")], ["Pieces", String(j.quantity)], ["Print by", j.print_due ? longDay(j.print_due) : ""], ["Ship by", j.ship_due ? longDay(j.ship_due) : ""]]} />
            {j.ready_to_print ? (
              <p className="font-body text-sm mt-4 flex flex-wrap gap-4">
                {j.proof && <a className="underline font-semibold" href={`/shop/jobs/${j.id}/file/proof`} target="_blank" rel="noopener">Approved proof {j.proof.version}</a>}
                {lineFiles(j.specs, j.design_key, j.render_key).map((f) => <a key={f.which} className="underline" href={`/shop/jobs/${j.id}/file/${f.which}`} target="_blank" rel="noopener">{f.label}</a>)}
              </p>
            ) : <p className="font-body text-sm mt-4">The artwork files appear here once the customer approves the proof. Do not print before then.</p>}
          </Card>
          <Card title="Blanks">
            {j.blanks ? <>
              <p className="font-body text-sm mb-2">Purchase order {j.blanks.po_number}: <Badge s={j.blanks.status}>{PO_STATUS[j.blanks.status] ?? j.blanks.status}</Badge>{j.blanks.expected_on ? ` Arriving ${longDay(j.blanks.expected_on)}.` : ""}{j.blanks.tracking ? ` Tracking ${j.blanks.carrier ?? ""} ${j.blanks.tracking}.` : ""}</p>
              <ul className="font-body text-sm">{j.blanks.lines.map((l, i) => <li key={i}>{l.qty} x {l.style} {l.color}, size {l.size}</li>)}</ul>
              <p className="font-body text-sm mt-2">Count them on arrival. Short, wrong or damaged? Report it below the same day.</p>
            </> : <p className="font-body text-sm">We are sourcing the blanks. You get an email when they ship.</p>}
          </Card>
          {j.qc && j.status !== "cancelled" && <QcCard jobId={j.id} qc={j.qc} upload={!["delivered", "cancelled"].includes(j.status)} photoHref={(p) => `/shop/jobs/${j.id}/qc/${p}`} />}
          {t && <Card title="Ship to"><p className="font-body text-sm">{[t.name, t.line1, t.line2, t.city, t.province, t.postal_code].filter(Boolean).join(", ")}</p><p className="font-body text-sm mt-2">Plain packaging: no flyers, prices or other branding in the box.</p></Card>}
          <Card title="History"><ol className="font-body text-sm flex flex-col gap-1">{(j.events ?? []).filter((e) => !(e.kind.startsWith("issue:") && isSourcing(e.kind.slice(6)))).map((e, i) => <li key={i}><span className="text-brand-black/70">{dayClock(e.at)}</span> {e.kind.replace(/[_:]/g, " ")}{e.note ? `: ${e.note}` : ""}</li>)}</ol></Card>
        </div>
        <aside className="flex flex-col gap-6">
          {j.status !== "cancelled" && <Card title="You are paid">
            <p className="font-body text-2xl font-semibold">{cad(j.payout_cents)}</p>
            {j.white_label && j.revenue_cents !== undefined && <Kv rows={[["Your store sold it for", cad(j.revenue_cents)], ["Blanks", cad(j.blanks_cost_cents ?? 0)], ["Platform fee", cad(j.platform_fee_cents ?? 0)]]} />}
            {!done && <p className="font-body text-sm mt-2">Scheduled when you mark it shipped.</p>}
          </Card>}
          {!done && (
            <Card title="Report a problem">
              <ShopAct id={j.id} number={j.number} step="issue" label="Send to Zillions" tone="plain">
                <label className="font-body text-sm">What went wrong<br /><select name="kind" className={input}>{ISSUES.map((k) => <option key={k} value={k}>{JOB_ISSUE[k]}</option>)}</select></label>
                <label className="font-body text-sm basis-full">Details (and a new date if late)<br /><textarea name="note" className={`${input} w-full h-24 py-2`} maxLength={2000} /></label>
              </ShopAct>
            </Card>
          )}
        </aside>
      </div>
    </>
  );
}
