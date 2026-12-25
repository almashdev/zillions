import { useCallback, useEffect, useState } from 'react';
import { money } from '../api';
import type { CalcResult, InvestorPage as Page } from '../portal-api';
import { openFile, portal } from '../portal-session';
import { INVESTMENT_STATUS } from '../portal-labels';
import { Loaded, longDay, longMonth, Msg, Pick, Pull, useAct, useLoad } from '../portal-ui';
import { useGo } from '../nav';
import { Button, Card, Field, H1, H2, Note, P } from '../ui';

const usd = (n: number) => (n < 0 ? `(${Math.round(-n).toLocaleString('en-CA')})` : Math.round(n).toLocaleString('en-CA'));
const pct = (n: number) => `${(n * 100).toFixed(1)}%`;
const SRC: Record<string, string> = { actual: 'last complete month', input: 'assumption', fallback: 'starting estimate' };
const c$ = (cents: number) => `$${(cents / 100).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// An investor's own page, opened by the private link in their email: each investment and its Returns, the yearly statements,
// the live company model, search traction and the return calculator (site: /investor/[token]). Closed while investors are off.
export function InvestorPage({ token }: { token: string }) {
  const go = useGo();
  const fn = useCallback(() => portal.investorPage(token), [token]);
  const { data: d, err, load } = useLoad(fn);
  const [problem, setProblem] = useState<string | null>(null);
  const m = d?.model;
  return (
    <Loaded ready={!!d} err={err} load={load}>
      <Pull onRefresh={load}>
        {d && m ? (
          <>
            <P quiet>Zillions investor</P>
            <H1>{d.portal.name}</H1>
            <P>The business plan, the financial forecast, the pitch deck, the feature decks and what each release added are in your investor portal (sign in with this email address).</P>
            <Button kind="quiet" title="Investor portal" onPress={() => go('/investor/sign-in')} />
            <H2>Your investments</H2>
            {d.portal.investments.length === 0 ? <P quiet>Nothing yet. Your Zillions contact sends the agreement to sign.</P> : d.portal.investments.filter((i) => i.status !== 'void').map((i) => (
              <Card key={i.id}>
                <H2>{i.number}: {money(i.amount_cents)} at {i.yearly_bps / 100}% a year</H2>
                <P quiet>{INVESTMENT_STATUS[i.status] ?? i.status}{i.invested_on ? `. Invested ${i.invested_on}, lockup to ${i.lockup_end}` : ''}{i.status === 'sent' ? '. The link to sign is in your email.' : ''}</P>
                <P>Invested now: {money(i.invested_now_cents)}{'\n'}Returns earned: {money(i.earned_cents)}{'\n'}Paid to you: {money(i.paid_cents)}{'\n'}To be paid: {money(i.owing_cents)}</P>
                {i.returns.length > 0 ? <Returns rows={i.returns} /> : null}
              </Card>
            ))}
            {d.portal.years.length > 0 ? (
              <>
                <H2>Statements</H2>
                {problem ? <Note kind="bad">{problem}</Note> : null}
                {d.portal.years.map((y) => <Button key={y} kind="quiet" title={`Statement for ${y} (PDF)`} onPress={async () => setProblem(await openFile(portal.statementPdf(token, y), `zillions-statement-${y}.pdf`))} />)}
              </>
            ) : null}
            <H2>The company model, live</H2>
            <P quiet>Actual months come from the company books as they close; the forecast is the team's current plan. Estimates, not promises.</P>
            <P>Starting from {m.base.month ? longMonth(m.base.month) : 'estimates (no complete month yet)'}: {usd(m.base.orders)} orders a month ({SRC[m.base.source.orders ?? 'fallback']}), CA${usd(m.base.orderValue)} an order ({SRC[m.base.source.orderValue ?? 'fallback']}), blanks and print shops {pct(m.base.productionPct)} of sales. Break-even month: {m.breakEven ? longMonth(m.breakEven) : 'not within five years'}.</P>
            {m.warnings.map((w) => <Note key={w} kind="warn">{w}</Note>)}
            <H2>Pro forma by model year (CA$)</H2>
            {m.years.map((y) => (
              <Card key={y.year}>
                <P>Year {y.year}{y.actualMonths ? ` (${y.actualMonths} actual)` : ''}</P>
                <P quiet>Orders {usd(y.orders)}{'\n'}Sales {usd(y.sales)}{'\n'}Gross profit {usd(y.grossProfit)}{'\n'}Gross margin {pct(y.grossMargin)}{'\n'}Operating costs {usd(y.opex)}{'\n'}EBITDA {usd(y.ebitda)}{'\n'}Investor returns {usd(y.investorReturns)}{'\n'}Net income {usd(y.netIncome)}{'\n'}Closing cash {usd(y.closingCash)}</P>
              </Card>
            ))}
            <H2>Month by month, the first {Math.min(12, m.months.length)} months (A actual, F forecast, CA$)</H2>
            {m.months.slice(0, 12).map((x) => (
              <Card key={x.month}>
                <P>{longMonth(x.month)} {x.kind}</P>
                <P quiet>Orders {usd(x.orders)}, sales {usd(x.sales)}, gross profit {usd(x.grossProfit)}{'\n'}Operating costs {usd(Object.values(x.opex).reduce((a, b) => a + b, 0))}, EBITDA {usd(x.ebitda)}{'\n'}Investor returns {usd(x.investorReturns)}, cash at the end {usd(x.closingCash)}</P>
              </Card>
            ))}
            {d.portal.model.search.length > 0 ? (
              <>
                <H2>Search traction</H2>
                {d.portal.model.search.map((s) => <Card key={s.month}><P>{longMonth(s.month)}</P><P quiet>Clicks {s.clicks.toLocaleString('en-CA')}, impressions {s.impressions.toLocaleString('en-CA')}, pages with clicks {s.pages}</P></Card>)}
              </>
            ) : null}
            <H2>Return calculator</H2>
            <Calculator token={token} d={d} />
            {d.notify_token ? <Button kind="quiet" title="Your notification choices" onPress={() => go(`/notifications/${d.notify_token}`)} /> : null}
          </>
        ) : null}
      </Pull>
    </Loaded>
  );
}

function Returns({ rows }: { rows: Page['portal']['investments'][number]['returns'] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button kind="quiet" title={`${open ? 'Hide' : 'Every Return'} (${rows.length})`} onPress={() => setOpen(!open)} />
      {open ? rows.map((r) => <P key={r.month} quiet>{longMonth(r.month)}: {money(r.return_cents)}, {r.mode === 'reinvest' ? 'reinvested' : r.paid_at ? 'paid' : r.payment_date ? `paid on ${longDay(r.payment_date)}` : 'no date set yet'}</P>) : null}
    </>
  );
}

// The return calculator: the investment agreement's rules, computed on the server by the same code the site's page uses.
function Calculator({ token, d }: { token: string; d: Page }) {
  const s = d.portal.settings; const act = useAct();
  const [amount, setAmount] = useState(String(Math.round(s.min_cents / 100))); const [mode, setMode] = useState('pay'); const [years, setYears] = useState('3');
  const [date, setDate] = useState(d.today); const [r, setR] = useState<CalcResult | null>(null); const [all, setAll] = useState(false);
  const run = useCallback(async () => {
    const x = await act.run(() => portal.investorCalc({ token, amount, mode, years: Number(years), date }), () => '');
    if (x.ok) { setR(x.data); act.setMsg(null); } else setR(null);
  }, [token, amount, mode, years, date]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setTimeout(run, 400); return () => clearTimeout(t); }, [run]);
  return (
    <>
      <Field label="Amount ($)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
      <Pick label="Returns" value={mode} options={[['pay', 'Paid monthly'], ['reinvest', 'Reinvested'], ['switch', 'Reinvested for a year, then paid']]} onChange={setMode} />
      <Pick label="Years" value={years} options={Array.from({ length: 10 }, (_, k) => [String(k + 1), String(k + 1)] as [string, string])} onChange={setYears} />
      <Field label="Investment Date (YYYY-MM-DD)" value={date} onChangeText={setDate} keyboardType="numbers-and-punctuation" maxLength={10} />
      <Msg m={act.msg} />
      <P quiet>At {s.yearly_bps / 100}% a year. No Return for the {s.lockup_months}-month lockup; then each month earns one twelfth of the yearly percentage on the amount at the start of the month, paid on day {s.payment_day} of the next month or added to the amount.</P>
      {r ? (
        <>
          <Card><P>Lockup ends: {longDay(r.lockupEndDate)}{'\n'}First payment: {r.firstPaymentDate ? longDay(r.firstPaymentDate) : 'None in this period'}{'\n'}Paid to you: {c$(r.totalPaidCents)}{'\n'}Invested on {longDay(r.endDate)}: {c$(r.finalInvestedCents)}</P></Card>
          <Button kind="quiet" title={`Month by month (${r.months.length} months)`} onPress={() => setAll(!all)} />
          {all ? r.months.map((x) => <P key={x.n} quiet>{longMonth(x.month)}: {c$(x.returnCents)} on {c$(x.openingCents)}, {x.mode === 'pay' ? `paid ${x.paymentDate ? longDay(x.paymentDate) : ''}` : 'reinvested'}</P>) : null}
        </>
      ) : null}
    </>
  );
}
