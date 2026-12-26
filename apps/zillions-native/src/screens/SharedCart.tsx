import { useState } from 'react';
import { fromSite } from '../cart';
import { cad, cart, day, shop, useLoad } from '../shop-session';
import { DesignPictures } from '../design/Garment';
import { useGo } from '../nav';
import { Line, Loaded, useSend } from '../shop-ui';
import { Button, Card, Field, H1, H2, Note, P, Screen, Pair, Said } from '../ui';

// The site's /cart/shared/[token]: a cart by its link at today's prices, the answer of the person who approves it, and a
// button that puts it in this phone's cart.
export function SharedCart({ token }: { token: string }) {
  const go = useGo(); const send = useSend();
  const { data: d, err, busy, reload } = useLoad(() => shop.sharedCart(token), [token]);
  const [f, setF] = useState({ name: '', note: '' });
  const answer = (approve: boolean) => send.run(() => shop.sharedCartDecide(token, { approve, ...f }), () => { void reload(); });
  return (
    <Loaded busy={busy} err={err} hasData={!!d} retry={reload}>
      {d ? (
        <Screen wide>
          <P quiet>Shared cart</P>
          <H1>{d.owner_name}'s cart</H1>
          <P>Shared {day(d.created_at)}. The prices are today's.</P>
          {d.note ? <Card><P>{d.note}</P></Card> : null}
          {d.status !== 'open' ? <Note kind={d.status === 'approved' ? 'ok' : 'warn'}>{d.status === 'approved' ? `${d.decided_by} approved this cart.` : `${d.decided_by} asked for a change.`}{d.decided_note ? ` "${d.decided_note}"` : ''}</Note> : null}
          {d.problem ? <Note kind="bad">{d.problem}</Note> : (
            <>
              <Pair>
                <>
                  <Card>
                    {d.items.map((i, n) => <Card key={n}><DesignPictures name={i.productName} type={i.productType} hex={i.colorHex} sides={i.sides} render={i.canvasRenderUrl} /><Line strong label={`${i.quantity} x ${i.productName}`} value={cad(Math.round(i.lineTotal * 100))} /><P quiet>{i.color}. {Object.entries(i.sizeBreakdown).map(([s, q]) => `${s} x ${q}`).join(', ')}</P></Card>)}
                    <Line label="Subtotal" value={cad(d.subtotal_cents)} />
                    <Line label="Shipping" value={d.shipping_cents ? cad(d.shipping_cents) : 'Free'} />
                    <Line strong label="Total before tax" value={cad(d.subtotal_cents + d.shipping_cents)} />
                  </Card>
                </>
                <>
                  {d.status === 'open' ? (
                    <Card>
                      <H2>Do you approve it?</H2>
                      <P quiet>We email your answer to {d.owner_name}. Approving does not place the order or charge anyone.</P>
                      <Field label="Your name" value={f.name} onChangeText={(v) => setF({ ...f, name: v })} autoComplete="name" />
                      <Field label="A note (needed when you ask for a change)" value={f.note} onChangeText={(v) => setF({ ...f, note: v })} multiline maxLength={1000} />
                      {send.msg ? <Said ok={send.msg.kind === 'ok'}>{send.msg.text}</Said> : null}
                      <Button kind="accent" title="Approve this cart" busy={send.busy} onPress={() => answer(true)} />
                      <Button kind="quiet" title="Ask for a change" disabled={send.busy} onPress={() => answer(false)} />
                    </Card>
                  ) : null}
                  <Button title="Put it in my cart" onPress={() => { for (const i of d.items) cart.add(fromSite(i)); go('/cart'); }} />
                </>
              </Pair>
            </>
          )}
        </Screen>
      ) : null}
    </Loaded>
  );
}
