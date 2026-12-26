import { useState } from 'react';
import { Share } from 'react-native';
import { cad, day, shop, useLoad } from '../shop-session';
import { useGo } from '../nav';
import { Line, Loaded, useSend } from '../shop-ui';
import { Button, Card, H1, Kicker, H2, P, Screen, Said } from '../ui';

const STATUS: Record<string, string> = { pending: 'Waiting for delivery', approved: 'Approved, to be paid', paid: 'Paid', reversed: 'Refunded, no commission' };

// The site's /partner/[token]: a referral partner's own page, opened by the private link in its welcome email. The money
// first, then its link and each order it brought with its commission. No customer name or address is ever shown.
export function Partner({ token }: { token: string }) {
  const go = useGo();
  const { data, err, busy, reload } = useLoad(() => shop.partner(token), [token]);
  const send = useSend();
  const [agreed, setAgreed] = useState(false);
  const p = data?.partner;
  const terms = data?.pending_terms && !agreed ? data.pending_terms : null;
  return (
    <Loaded busy={busy} err={err} hasData={!!data} retry={reload}>
      {data && p ? (
        <Screen>
          <Kicker>Zillions partner</Kicker>
          <H1>{p.name}</H1>
          <Card>
            <Line strong label="Paid to you" value={cad(p.paid_cents)} />
            <Line label="Approved" value={cad(p.approved_cents)} />
            <Line label="Waiting" value={cad(p.pending_cents)} />
            <Line label="Clicks" value={String(p.clicks)} />
          </Card>
          <P>Share your link. Every order placed within {p.cookie_days} days of a click on it earns you {p.commission_pct}% of the order before tax and shipping, approved {p.approve_days} days after delivery.</P>
          <Card>
            <P>Your link: {data.link}</P>
            <Button title="Share your link" onPress={() => { void Share.share({ message: data.link }); }} />
          </Card>
          <H2>Orders you brought</H2>
          {p.commissions.length === 0 ? <P>No orders yet. They appear here the day they are paid.</P> : p.commissions.map((c) => (
            <Card key={c.order_number}>
              <Line strong label={c.order_number} value={cad(c.amount_cents)} />
              <P quiet>{day(c.on)}, {STATUS[c.status] ?? c.status}</P>
            </Card>
          ))}
          <P quiet>Questions about a payment? Reply to any email from us. Keep this page's address private: it opens your figures without a password.</P>
          {data.notify_token ? <Button kind="quiet" title="Your notification choices" onPress={() => go(`/notifications/${data.notify_token}`)} /> : null}
          {terms ? (
            <Card>
              <H2>Updated partner terms</H2>
              <P>{terms.summary}</P>
              {send.msg ? <Said ok={send.msg.kind === 'ok'}>{send.msg.text}</Said> : null}
              <Button kind="accent" title="I agree" busy={send.busy} onPress={() => send.run(() => shop.partnerTerms(token, terms.version), () => setAgreed(true))} />
            </Card>
          ) : null}
        </Screen>
      ) : null}
    </Loaded>
  );
}
