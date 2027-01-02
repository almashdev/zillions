import { useCallback } from 'react';
import { money } from '../api';
import type { ChargeRow, StatementRow } from '../portal-api';
import { portal } from '../portal-session';
import { useGo } from '../nav';
import { Loaded, longDay, longMonth, PullList, useLoad } from '../portal-ui';
import { Card, H2, P } from '../ui';

const CHARGE = { open: 'Open', paid: 'Paid', void: 'Void' } as const;
const chargeLine = (c: ChargeRow) => c.status === 'void' ? `Void${c.why ? `: ${c.why}` : ', nothing to pay'}` : c.status === 'paid' ? `Paid${c.paid_at ? ` ${longDay(c.paid_at)}` : ''}` : c.left_cents < c.amount_cents ? `${money(c.left_cents)} of ${money(c.amount_cents)} is open` : 'Open';
// The shop's monthly statements, newest first: what it earned, what was charged and what was paid (site: /shop/statements).
export function ShopStatements() {
  const go = useGo();
  const fn = useCallback(() => portal.statements(), []);
  const { data, err, load } = useLoad(fn);
  return (
    <Loaded ready={!!data} err={err} load={load}>
      <PullList<StatementRow>
        title="Statements" rows={data?.rows ?? null} load={load} rowKey={(s) => s.id} match={(s, q) => `${s.period_start} ${longMonth(s.period_start)}`.toLowerCase().includes(q)}
        header={<P quiet>A statement for each month arrives on the 2nd of the next month, by email and here.</P>}
        empty={{ title: 'No statements yet', body: 'The first one comes after your first month of jobs.' }}
        footer={<><H2>Charges and plan payments</H2>
          {(data?.charges ?? []).length === 0 ? <P quiet>No charges. Nothing to pay.</P> : <P quiet>An open charge comes off your next payout by itself.</P>}
          {(data?.charges ?? []).map((c) => <Card key={c.id} label={`${c.number}, ${money(c.amount_cents)}, ${CHARGE[c.status]}`}><P bold>{c.number}: {money(c.amount_cents)}</P><P quiet>{c.what}</P><P quiet>{chargeLine(c)}</P></Card>)}</>}
        render={(s) => <Card label={`Statement, ${longMonth(s.period_start)}`} onPress={() => go(`/shop/statements/${s.id}`)}><P bold>{longMonth(s.period_start)}</P><P quiet>Earned {money(s.earned_cents)}, charges {money(s.charges_cents)}, paid {money(s.paid_cents)}</P></Card>} />
    </Loaded>
  );
}
