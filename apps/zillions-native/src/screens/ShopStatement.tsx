import { useCallback } from 'react';
import { Share } from 'react-native';
import { money } from '../api';
import { portal } from '../portal-session';
import { Loaded, longDay, longMonth, Pull, useLoad } from '../portal-ui';
import { Line } from '../shop-ui';
import { Button, Card, H1, H2, P } from '../ui';

// A print shop's monthly statement, the same as for Finance (site: /shop/statements/[id]).
export function ShopStatement({ id }: { id: string }) {
  const fn = useCallback(() => portal.statement(id), [id]);
  const { data: s, err, load } = useLoad(fn);
  const share = () => { if (s) Share.share({ message: [`Statement, ${longMonth(s.period_start)}: ${s.shop_name}`, `Earned ${money(s.earned_cents)}, charges ${money(s.charges_cents)}, paid ${money(s.paid_cents)}, still to be paid ${money(s.pending_cents)}`,
    ...s.jobs.map((j) => `Job ${j.number}${j.reprint ? ' (reprint)' : ''}, shipped ${j.shipped_on}, ${j.pieces} ${j.pieces === 1 ? 'piece' : 'pieces'}: ${money(j.earned_cents)}`)].join('\n') }); };
  return (
    <Loaded ready={!!s} err={err} load={load}>
      <Pull onRefresh={load}>
        {s ? (
          <>
            <H1>Statement, {longMonth(s.period_start)}</H1>
            <P>{s.shop_name}{s.shop_address ? `, ${s.shop_address}` : ''}. From {longDay(s.period_start)} to {longDay(s.period_end)}.</P>
            <Card><Line label="Earned" value={money(s.earned_cents)} /><Line label="Charges" value={money(s.charges_cents)} /><Line label="Paid in the month" value={money(s.paid_cents)} /><Line strong label="Still to be paid" value={money(s.pending_cents)} /></Card>
            <H2>Jobs shipped</H2>
            {s.jobs.length === 0 ? <P quiet>None.</P> : s.jobs.map((j) => <Card key={j.number}><P>{j.number}{j.reprint ? ' (reprint)' : ''}: {money(j.earned_cents)}</P><P quiet>Shipped {longDay(j.shipped_on)}. {j.item}, {j.pieces} {j.pieces === 1 ? 'piece' : 'pieces'}.</P></Card>)}
            <H2>Charges</H2>
            {s.charges.length === 0 ? <P quiet>None.</P> : s.charges.map((c, i) => <Card key={i}><P>{c.reason}: {money(c.amount_cents)}</P><P quiet>{longDay(c.on)}</P></Card>)}
            <H2>Payments sent</H2>
            {s.payouts.length === 0 ? <P quiet>None.</P> : s.payouts.map((p) => <Card key={p.reference}><P>{p.reference}: {money(p.amount_cents)}</P><P quiet>Sent {longDay(p.sent_on)}{p.transfer_id ? `. Transfer ${p.transfer_id}` : ''}</P></Card>)}
            <P quiet>Charges come off your next payments. Earned less charges equals what was paid plus what is still to be paid. Questions: reply to the statement email.</P>
            <Button kind="quiet" title="Share this statement" onPress={share} />
          </>
        ) : null}
      </Pull>
    </Loaded>
  );
}
