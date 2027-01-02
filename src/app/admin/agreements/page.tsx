import Link from "next/link";
import { Act } from "@/features/staff/Act";
import { Badge, Card, PageHead } from "@/features/staff/kit";
import { Live } from "@/features/staff/Live";
import { needStaff, read, when } from "@/features/staff/need";
import { FEE_NAME, type AgreementRow, type ShopFees } from "@/features/staff/agreements";
import { longDay } from "@/lib/clock";
import { Listed } from "@almash/kit/list/listed";

export const metadata = { title: "Agreements and fees" };
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";

// What print shops, customers and investors sign, and the fees shops pay. A change is told before it counts (0234).
export default async function Agreements() {
  const staff = await needStaff();
  const [rows, f] = await Promise.all([read<AgreementRow[]>(staff, "admin_read", "agreements"), read<ShopFees>(staff, "admin_read", "shop_fees")]);
  if (!rows || !f) return <PageHead title="Agreements and fees" purpose="This page is for Admin." />;
  return (
    <>
      <Live topics={["agreements", "stores", "fulfilment"]} />
      <PageHead title="Agreements and fees" kicker="Admin" purpose="Change a text or a fee here. Print shops are told before it counts." />
      <ul className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8" data-testid="agreements">{rows.map((r) => (
        <li key={r.kind} className="bg-white border border-brand-grey-dark p-4 font-body text-sm flex flex-col gap-2">
          <h2 className="text-xl"><Link href={`/admin/agreements/${r.kind}`} className="underline">{r.title}</Link></h2>
          <p>{r.about}</p>
          <p className="text-brand-black/70">Version {r.version}, {when(r.published_at)}</p>
          {r.draft && <p><Badge s="draft">Draft to publish</Badge></p>}
          {!!r.waiting && <p className="font-semibold">{r.waiting} {r.waiting === 1 ? "shop has" : "shops have"} not signed it yet</p>}
        </li>))}</ul>
      <Card title="Change a fee" id="fees">
        <p className="font-body text-sm mb-4">A new store pays {f.platform_fee}%. A payout goes {f.payout_days} {f.payout_days === 1 ? "day" : "days"} after a job ships. A higher fee or a longer wait starts {f.notice_days} days ahead or later; a lower one may start today.</p>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Act action="shop_fee_act" label="Plan the fee" done="Planned." fields={{ do: "plan", what: "platform_fee" }} ask="Each shop it is about gets an email now. Plan this fee?">
            <h3 className="basis-full font-body font-bold text-sm">Platform fee</h3>
            <label className="font-body text-sm basis-full">For<br /><select name="store_id" className={`${input} w-full`}><option value="">Each store on {f.platform_fee}%, and new stores</option>{f.stores.map((s) => <option key={s.id} value={s.id}>{s.name}, {s.fee}% now</option>)}</select></label>
            <label className="font-body text-sm">New fee (%)<br /><input name="value" inputMode="decimal" required maxLength={6} autoComplete="off" className={`${input} w-28`} /></label>
            <label className="font-body text-sm">Starts on<br /><input type="date" name="starts_on" min={f.today} defaultValue={f.first_day} className={input} /></label>
            <label className="font-body text-sm basis-full">Why (they read it, optional)<br /><input name="note" maxLength={400} autoComplete="off" className={`${input} w-full`} /></label>
          </Act>
          <Act action="shop_fee_act" label="Plan the days" done="Planned." fields={{ do: "plan", what: "payout_days" }} ask="Each shop gets an email now. Plan this change?">
            <h3 className="basis-full font-body font-bold text-sm">Days from shipped to paid</h3>
            <p className="font-body text-sm basis-full">These days are in the agreement each shop signed. With more days a shop keeps the days it signed for until it signs again; it is asked to on the day this starts.</p>
            <label className="font-body text-sm">New days<br /><input name="value" inputMode="numeric" required maxLength={2} autoComplete="off" className={`${input} w-28`} /></label>
            <label className="font-body text-sm">Starts on<br /><input type="date" name="starts_on" min={f.today} defaultValue={f.first_day} className={input} /></label>
            <label className="font-body text-sm basis-full">Why (they read it, optional)<br /><input name="note" maxLength={400} autoComplete="off" className={`${input} w-full`} /></label>
          </Act>
        </div>
      </Card>
      <h2 className="text-2xl mt-8 mb-3">Changes</h2>
      {f.changes.length === 0 ? <p className="adm-empty">No change planned or made yet.</p> : (
        <Listed id="shop-fee-changes" filters={["Status"]} by={f.changes.map((c) => ({ Fee: FEE_NAME[c.what], Status: c.state, Starts: c.starts_on }))}><ul className="bg-white border border-brand-grey-dark divide-y divide-brand-grey-dark" data-testid="fee-changes">{f.changes.map((c) => (
          <li key={c.id} data-row={c.id} className="p-4 font-body text-sm flex flex-col gap-2">
            <p><strong>{FEE_NAME[c.what]}: {c.was} to {c.value}</strong>{c.what === "platform_fee" ? `, ${c.store ?? "each store on the old fee"}` : ""} <Badge s={c.state === "planned" ? "queued" : c.state === "started" ? "ok" : "withdrawn"}>{c.state === "planned" ? "Planned" : c.state === "started" ? "Started" : "Called off"}</Badge></p>
            <p>{c.state === "called off" ? "Was to start" : c.state === "planned" ? "Starts" : "Started"} on {longDay(c.starts_on)}. {c.told} {c.told === 1 ? "shop" : "shops"} told{c.by ? ` by ${c.by}` : ""}.{c.note ? ` ${c.note}` : ""}</p>
            {c.state === "planned" && <Act action="shop_fee_act" label="Call it off" tone="plain" fields={{ do: "cancel", id: c.id }} done="Called off." ask="The shops are told that nothing changes. Call it off?" />}
          </li>))}</ul></Listed>)}
    </>
  );
}
