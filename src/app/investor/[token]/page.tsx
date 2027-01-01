import Link from "next/link";
import { call } from "@/server/db";
import { sha256 } from "@/server/session";
import { TermsPopup, type TermsPending } from "@/features/r48/Popups";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { cad } from "@/features/orders/OrderSummary";
import { ModelSheets } from "@/features/investors/ModelSheets";
import { ReturnsCalculator } from "@/features/investors/ReturnsCalculator";
import { readInputs, runModel } from "@/features/investors/model";
import { firstOfNextMonth } from "@/features/investors/returns";
import { privateMeta } from "@/lib/pages";
import { dueOn, investorPortal, STATUS } from "@/server/investors";
import { longMonth } from "@/lib/clock";
import { isoDay } from "@almash/kit/time";

export const metadata: Metadata = privateMeta("Your investor page");
export const dynamic = "force-dynamic";

// An investor's own page, opened by the private link in their email: each investment and its Returns, the yearly
// statements, the live company model, search traction and the return calculator. Closed while investors are off.
export default async function InvestorPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const v = await investorPortal(token);
  const extra = v ? await call<{ pending: TermsPending | null; notify_token: string | null } | null>("portal_terms", "investor", sha256(token)).catch(() => null) : null;
  if (!v) notFound();
  const model = runModel(v.model.actuals, readInputs(v.model.inputs), v.model.investors);
  const s = v.settings;
  return (
    <StorefrontLayout>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 font-body flex flex-col gap-8">
        <div><p className="label-red mb-2">Zillions investor</p><h1 className="font-display text-5xl tracking-widest">{v.name}</h1></div>
        <p className="text-sm">The business plan, the financial forecast, the pitch deck, the feature decks and what each release added are in your <Link className="underline" href="/investor/sign-in">investor portal</Link> (sign in with this email address).</p>
        <section aria-labelledby="inv-h"><h2 id="inv-h" className="text-2xl mb-3">Your investments</h2>
          {v.investments.length === 0 && <p>Nothing yet. Your Zillions contact sends the agreement to sign.</p>}
          <div className="flex flex-col gap-4">{v.investments.filter((i) => i.status !== "void").map((i) => (
            <div key={i.id} className="bg-white border border-brand-grey-dark p-4">
              <h3 className="text-xl font-semibold">{i.number}: {cad(i.amount_cents)} at {i.yearly_bps / 100}% a year</h3>
              <p className="text-sm mb-2">{STATUS[i.status] ?? i.status}{i.invested_on ? `. Invested ${i.invested_on}, lockup to ${i.lockup_end}` : ""}{i.status === "sent" ? ". The link to sign is in your email." : ""}</p>
              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                {[["Invested now", cad(i.invested_now_cents)], ["Returns earned", cad(i.earned_cents)], ["Paid to you", cad(i.paid_cents)], ["To be paid", cad(i.owing_cents)]].map(([k, x]) => <div key={k}><dt>{k}</dt><dd className="text-lg font-semibold">{x}</dd></div>)}
              </dl>
              {i.returns.length > 0 && <details className="mt-3 text-sm"><summary className="cursor-pointer underline">Every Return ({i.returns.length})</summary>
                <ul className="mt-2">{i.returns.map((r) => <li key={r.month}>{longMonth(r.month)}: {cad(r.return_cents)}, {r.mode === "reinvest" ? "reinvested" : r.paid_at ? "paid" : dueOn(r.payment_date, "paid on")}</li>)}</ul></details>}
            </div>))}</div>
        </section>
        {v.years.length > 0 && <section aria-labelledby="st-h"><h2 id="st-h" className="text-2xl mb-3">Statements</h2>
          <ul className="flex flex-wrap gap-4">{v.years.map((y) => <li key={y}><a className="underline" download href={`/investor/${token}/statements/${y}`}>Statement for {y} (PDF)</a></li>)}</ul></section>}
        <section aria-labelledby="model-h"><h2 id="model-h" className="text-2xl mb-3">The company model, live</h2>
          <p className="text-sm mb-3">Actual months come from the company books as they close; the forecast is the team's current plan. Estimates, not promises.</p>
          <ModelSheets model={model} months={12} /></section>
        {v.model.search.length > 0 && <section aria-labelledby="search-h"><h2 id="search-h" className="text-2xl mb-3">Search traction</h2>
          <div role="region" aria-label="Search traction by month" tabIndex={0} className="overflow-x-auto"><table className="w-full text-sm"><caption className="sr-only">Google search clicks and impressions by month</caption>
            <thead><tr className="text-left"><th scope="col" className="p-2">Month</th><th scope="col" className="p-2 text-right">Clicks</th><th scope="col" className="p-2 text-right">Impressions</th><th scope="col" className="p-2 text-right">Pages with clicks</th></tr></thead>
            <tbody>{v.model.search.map((m) => <tr key={m.month} className="border-t border-brand-grey-dark"><td className="p-2">{longMonth(m.month)}</td><td className="p-2 text-right">{m.clicks.toLocaleString("en-CA")}</td>
              <td className="p-2 text-right">{m.impressions.toLocaleString("en-CA")}</td><td className="p-2 text-right">{m.pages}</td></tr>)}</tbody></table></div></section>}
        <section aria-labelledby="calc-h"><h2 id="calc-h" className="text-2xl mb-3">Return calculator</h2>
          <ReturnsCalculator yearlyBps={s.yearly_bps} minCents={s.min_cents} lockupMonths={s.lockup_months} paymentDay={s.payment_day} defaultDate={firstOfNextMonth(isoDay())} /></section>
      </div>
      {extra?.notify_token && <p className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pb-10 font-body text-sm"><a href={`/notifications/${extra.notify_token}`} className="underline hover:text-brand-red inline-flex items-center min-h-11">Your notification choices</a></p>}
      <TermsPopup terms={extra?.pending ?? null} portalKey={token} />
    </StorefrontLayout>
  );
}
