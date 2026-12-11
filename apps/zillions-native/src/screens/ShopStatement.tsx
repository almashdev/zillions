import { useCallback } from 'react';
import { Share } from 'react-native';
import { money } from '../api';
import { portal } from '../portal-session';
import { useGo } from '../nav';
import { Loaded, Pull, useLoad } from '../portal-ui';
import { Button, Card, H1, H2, P } from '../ui';

const month = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-CA', { month: 'long', year: 'numeric', timeZone: 'UTC' });
// A print shop's monthly statement, the same as for Finance (site: /shop/statements/[id]).
export function ShopStatement({ id }: { id: string }) {
  const go = useGo();
  const fn = useCallback(() => portal.statement(id), [id]);
  const { data: s, err, load } = useLoad(fn);
  const share = () => { if (s) Share.share({ message: [`Statement, ${month(s.period_start)}: ${s.shop_name}`, `Earned ${money(s.earned_cents)}, charges ${money(s.charges_cents)}, paid ${money(s.paid_cents)}, still to be paid ${money(s.pending_cents)}`,
    ...s.jobs.map((j) => `Job ${j.number}${j.reprint ? ' (reprint)' : ''}, shipped ${j.shipped_on}, ${j.pieces} pieces: ${money(j.earned_cents)}`)].join('\n') }); };
  return (
    <Loaded ready={!!s} err={err} load={load}>
      <Pull onRefresh={load}>
        <Button kind="quiet" title="All statements" onPress={() => go('/shop/statements')} />
        {s ? (
          <>
            <H1>Statement, {month(s.period_start)}</H1>
            <P>{s.shop_name}{s.shop_address ? `, ${s.shop_address}` : ''}. From {s.period_start} to {s.period_end}.</P>
            <Card><P>Earned: {money(s.earned_cents)}</P><P>Charges: {money(s.charges_cents)}</P><P>Paid in the month: {money(s.paid_cents)}</P><P>Still to be paid: {money(s.pending_cents)}</P></Card>
            <H2>Jobs shipped</H2>
            {s.jobs.length === 0 ? <P quiet>None.</P> : s.jobs.map((j) => <Card key={j.number}><P>{j.number}{j.reprint ? ' (reprint)' : ''}: {money(j.earned_cents)}</P><P quiet>Shipped {j.shipped_on}. {j.item}, {j.pieces} pieces.</P></Card>)}
            <H2>Charges</H2>
            {s.charges.length === 0 ? <P quiet>None.</P> : s.charges.map((c, i) => <Card key={i}><P>{c.reason}: {money(c.amount_cents)}</P><P quiet>{c.on}</P></Card>)}
            <H2>Payments sent</H2>
            {s.payouts.length === 0 ? <P quiet>None.</P> : s.payouts.map((p) => <Card key={p.reference}><P>{p.reference}: {money(p.amount_cents)}</P><P quiet>Sent {p.sent_on}{p.transfer_id ? `. Transfer ${p.transfer_id}` : ''}</P></Card>)}
            <P quiet>Charges come off your next payments. Earned less charges equals what was paid plus what is still to be paid. Questions: reply to the statement email.</P>
            <Button kind="quiet" title="Share this statement" onPress={share} />
          </>
        ) : null}
      </Pull>
    </Loaded>
  );
}
