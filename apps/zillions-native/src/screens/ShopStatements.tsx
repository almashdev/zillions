import { useCallback } from 'react';
import { money } from '../api';
import type { StatementRow } from '../portal-api';
import { portal } from '../portal-session';
import { useGo } from '../nav';
import { Loaded, longMonth, PullList, useLoad } from '../portal-ui';
import { Card, P } from '../ui';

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
        render={(s) => <Card label={`Statement, ${longMonth(s.period_start)}`} onPress={() => go(`/shop/statements/${s.id}`)}><P bold>{longMonth(s.period_start)}</P><P quiet>Earned {money(s.earned_cents)}, charges {money(s.charges_cents)}, paid {money(s.paid_cents)}</P></Card>} />
    </Loaded>
  );
}
