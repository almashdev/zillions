import Link from "next/link";
import { ShareLink } from "@/features/ui/CopyLine";
import { Badge, Card, PageHead } from "@/features/staff/kit";
import { cad } from "@/features/orders/OrderSummary";
import { REWARD_STATUS, type Referrals } from "@/features/shop/labels";
import { NotMember } from "@/features/shop/NotMember";
import { call } from "@/server/db";
import { currentShop } from "@/server/fulfilment";

export const metadata = { title: "Referrals" };
export const dynamic = "force-dynamic";

// The shop's referral link and the shops that joined through it, newest first, with where each reward stands.
export default async function ShopReferrals() {
  const { me, home } = await currentShop();
  if (!home || !me) return <NotMember email={me?.email ?? ""} />;
  const r = await call<Referrals | null>("shop_referrals", me.id);
  if (!r) return <NotMember email={me.email} />;
  return (
    <>
      <PageHead title="Referrals" purpose={`Know a print shop that would like more work? Send them your link. Once we approve them and they ship their first ${r.after_jobs} jobs, you earn ${cad(r.reward_cents)}.`} />
      {r.enabled ? (
        <Card title="Your link" tone="next">
          <div data-testid="referral-link"><ShareLink url={r.link} title="Print for Zillions" label="Your link" /></div>
          <p className="font-body text-sm mt-2">Share it by email or text. The shop applies on our print shop page, and the application is tied to you.</p>
        </Card>
      ) : <Card title="Referrals are paused"><p className="font-body">We are not taking referrals right now. Shops you referred before still earn their reward.</p></Card>}
      <ul className="flex flex-col gap-3 font-body mt-6" data-testid="referrals">
        {r.rows.length === 0 && <li>No shops have joined through your link yet.</li>}
        {r.rows.map((x) => (
          <li key={x.id} className="bg-white border border-brand-grey-dark p-4">
            <span className="flex flex-wrap items-center gap-3"><strong>{x.shop}</strong><Badge s={x.status}>{REWARD_STATUS[x.status] ?? x.status}</Badge></span>
            <span className="block text-sm mt-1">{cad(x.amount_cents)}. {x.status === "waiting" ? `${x.jobs_shipped} of ${x.after_jobs} jobs shipped.` : x.status === "due" ? "We send it within 7 days." : x.reference ? `Reference ${x.reference}.` : ""}</span>
          </li>
        ))}
      </ul>
      <p className="font-body text-sm mt-6">Questions about a reward? <Link href="/shop/guide" className="underline">Read the guide</Link> or reply to any of our emails.</p>
    </>
  );
}
