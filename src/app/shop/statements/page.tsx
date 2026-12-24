import Link from "next/link";
import { PageHead } from "@/features/staff/kit";
import { cad } from "@/features/orders/OrderSummary";
import { NotMember } from "@/features/shop/NotMember";
import { call } from "@/server/db";
import { currentShop } from "@/server/fulfilment";
import { longDay } from "@/lib/clock";

export const metadata = { title: "Statements" };
export const dynamic = "force-dynamic";

// The shop's monthly statements, newest first: what it earned, what was charged and what was paid.
export default async function ShopStatements() {
  const { me, home } = await currentShop();
  if (!home || !me) return <NotMember email={me?.email ?? ""} />;
  const rows = (await call<Array<{ id: string; period_start: string; earned_cents: number; charges_cents: number; paid_cents: number }> | null>("shop_statements", me.id)) ?? [];
  return (
    <>
      <PageHead title="Statements" purpose="A statement for each month arrives on the 2nd of the next month, by email and here." />
      <ul className="flex flex-col gap-3 font-body" data-testid="statements">
        {rows.length === 0 && <li>No statements yet. The first one comes after your first month of jobs.</li>}
        {rows.map((s) => <li key={s.id}><Link href={`/shop/statements/${s.id}`} className="block bg-white border border-brand-grey-dark p-4 hover:border-brand-red"><strong>{longDay(s.period_start).replace(/ \d+,/, "")}</strong>: earned {cad(s.earned_cents)}, charges {cad(s.charges_cents)}, paid {cad(s.paid_cents)}</Link></li>)}
      </ul>
    </>
  );
}
