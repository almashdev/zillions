import Link from "next/link";
import { Badge, Card, PageHead, Tiles } from "@/features/staff/kit";
import { cad } from "@/features/orders/OrderSummary";
import { SHOP_JOB_STATUS, SHOP_STATUS, canPrint, isSourcing, shopIssue } from "@/features/shop/labels";
import { NotMember } from "@/features/shop/NotMember";
import { currentShop } from "@/server/fulfilment";
import { longDay } from "@/lib/clock";

export const metadata = { title: "Jobs" };
export const dynamic = "force-dynamic";

// The shop's home: what to set up first, then the jobs (open first, newest first) and what is owed.
export default async function ShopHomePage({ searchParams }: { searchParams: Promise<{ agreement?: string }> }) {
  const { me, home } = await currentShop();
  if (!home) return <NotMember email={me?.email ?? ""} />;
  const s = home.shop;
  const open = home.jobs.filter((j) => !["shipped", "delivered", "cancelled"].includes(j.status));
  const setup: Array<[boolean, string, string]> = [
    [s.capabilities.length > 0 && home.rates.length > 0 && !!s.address?.line1, "Add your methods, rates and delivery address", "/shop/profile"],
    [!!s.agreement_signed_at, "Sign the partner agreement", "/shop/agreement"],
    [!!home.payout_account?.payouts_enabled || home.bank_added, "Add your bank account", "/shop/payouts"]
  ];
  const owed = home.payouts.filter((p) => ["pending", "held", "sending"].includes(p.status)).reduce((a, p) => a + p.amount_cents, 0);
  return (
    <>
      <PageHead title={s.name} kicker={SHOP_STATUS[s.status] ?? s.status} purpose="New jobs arrive here with the blanks shipped to you. Mark each step so the customer and our team see where it is." />
      {(await searchParams).agreement === "unavailable" && <p role="alert" className="font-body text-brand-red mb-4">The agreement could not be opened. Add your rates first, then try again.</p>}
      {setup.some(([done]) => !done) && (
        <Card title="Set up your shop" tone="next">
          <ol className="font-body flex flex-col gap-2">{setup.map(([done, text, href]) => <li key={href}>{done ? "Done: " : ""}<Link href={href} className={done ? "" : "underline font-semibold"}>{text}</Link></li>)}</ol>
          {s.status === "approved" && <p className="font-body text-sm mt-3">Your shop goes live as soon as the agreement is signed and your rates and address are in.</p>}
        </Card>
      )}
      <div className="shop-tiles"><Tiles items={[{ k: "Open jobs", v: open.length }, { k: "Pieces in hand", v: s.open_pieces, sub: `of ${s.capacity_per_day} a day` }, { k: "Scheduled to you", v: cad(owed), href: "/shop/payouts" }]} /></div>
      <div className="flex flex-col gap-3 mt-6" data-testid="shop-jobs">
        {home.jobs.length === 0 && <p className="font-body">No jobs yet. They arrive here and by email.</p>}
        {home.jobs.map((j) => (
          <Link key={j.id} href={`/shop/jobs/${j.id}`} className="block bg-white border border-brand-grey-dark p-4 hover:border-brand-red">
            <span className="flex flex-wrap items-center gap-3 font-body"><strong>Job {j.number}</strong><Badge s={j.status}>{SHOP_JOB_STATUS[j.status] ?? j.status}</Badge>{j.issue && <span className={isSourcing(j.issue) ? "" : "text-brand-red"}>{shopIssue(j.issue)}</span>}{canPrint(j) && <span className="font-semibold">Ready to print</span>}</span>
            <span className="block font-body text-sm mt-1">{j.item}</span>
            <span className="block font-body text-sm text-brand-black/70 mt-1">{j.ship_due ? `Ship by ${longDay(j.ship_due)}. ` : ""}{j.status === "cancelled" ? "" : `You are paid ${cad(j.payout_cents)}.`}</span>
          </Link>
        ))}
      </div>
    </>
  );
}
