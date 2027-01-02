import { useState } from 'react';
import { Share, Text, View } from 'react-native';
import { cad, shop, useLoad } from '../shop-session';
import { useGo } from '../nav';
import { Choices, Loaded, useSend } from '../shop-ui';
import { Button, Card, Field, H1, H2, Note, P, Said, Screen, success, useTheme } from '../ui';
import { font, space, type } from '../theme';

/** One fact to type in the bank app, with a button that hands it over. */
export function Fact({ label, value, send }: { label: string; value: string; send?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
      <View style={{ flex: 1 }}><Text style={{ color: c.text2, fontSize: type.small, fontFamily: font.body }}>{label}</Text><Text selectable style={{ color: c.text, fontSize: type.body, fontFamily: font.bodyBold }}>{value}</Text></View>
      <Button kind="quiet" title="Copy or send" onPress={() => { void Share.share({ message: send ?? value }); }} />
    </View>
  );
}

/** Pay what an order owes with a gift card (the site's src/features/gifts/GiftCode.tsx). */
export function GiftPay({ t, reload }: { t: string; reload: () => void }) {
  const [code, setCode] = useState(''), send = useSend(code);
  return (
    <Card>
      <H2>Pay with a gift card</H2>
      <Field label="Gift card code" value={code} onChangeText={setCode} maxLength={30} autoCapitalize="characters" autoCorrect={false} autoComplete="off" />
      {send.msg ? <Said ok={send.msg.kind === 'ok'}>{send.msg.text}</Said> : null}
      <Button kind="quiet" title="Pay with the card" busy={send.busy} onPress={() => send.run(() => shop.orderDo(t, 'gift', { code }), (d) => { success(); setCode(''); send.setMsg({ kind: 'ok', text: d.message }); reload(); })} />
    </Card>
  );
}

function Balance() {
  const [code, setCode] = useState(''), send = useSend(code);
  return (
    <Card>
      <H2>You have a gift card</H2>
      <P>Place your order as usual. On the page of your order, type the code under Pay with a gift card. Here you see what is left on it.</P>
      <Field label="Gift card code" value={code} onChangeText={setCode} maxLength={30} autoCapitalize="characters" autoCorrect={false} autoComplete="off" />
      {send.msg ? <Said ok={send.msg.kind === 'ok'}>{send.msg.text}</Said> : null}
      <Button kind="quiet" title="See what is left" busy={send.busy} onPress={() => send.run(() => shop.giftDo('balance', { code }), (d) => send.setMsg({ kind: 'ok', text: d.message }))} />
    </Card>
  );
}

// The site's /gift-cards: ask for a card, then the page of that card shows how to pay. The code goes only by email.
export function GiftCards() {
  const go = useGo(), { data, err, busy, reload } = useLoad(() => shop.giftShop(), []);
  const [f, setF] = useState({ dollars: '', own: '', for: 'other', for_name: '', for_email: '', message: '', send_on: '', name: '', email: '' });
  const send = useSend(f), set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const s = data?.shop, dollars = f.dollars || String((s?.amounts_cents[0] ?? s?.min_cents ?? 0) / 100), { own, ...rest } = f;
  return (
    <Loaded busy={busy} err={err} hasData={!!data} retry={reload}>
      {data && s ? (
        <Screen>
          <H1>Gift cards</H1>
          <P>A gift card keeps its value until it is used. It pays for anything at Zillions, tax and shipping included, and what is left stays on the card.</P>
          {s.enabled ? (
            <Card>
              <Choices label="How much is on it? (CAD)" options={[...s.amounts_cents.map((c) => ({ value: String(c / 100), label: cad(c) })), { value: 'own', label: 'Another amount' }]} value={dollars} onChange={set('dollars')} />
              {dollars === 'own' ? <Field label={`Amount in whole dollars, ${cad(s.min_cents)} to ${cad(s.max_cents)}`} value={f.own} onChangeText={set('own')} keyboardType="number-pad" maxLength={5} /> : null}
              <Choices label="Who is it for?" options={[{ value: 'other', label: 'Someone else' }, { value: 'me', label: 'Me' }]} value={f.for} onChange={set('for')} />
              {f.for === 'other' ? <>
                <Field label="Their name" value={f.for_name} onChangeText={set('for_name')} maxLength={100} />
                <Field label="Their email" value={f.for_email} onChangeText={set('for_email')} maxLength={200} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
                <Field label="A message in the email (optional)" value={f.message} onChangeText={set('message')} multiline maxLength={300} />
                <Field label="Send it on (YYYY-MM-DD, empty sends it when your payment is in)" value={f.send_on} onChangeText={set('send_on')} keyboardType="numbers-and-punctuation" maxLength={10} />
              </> : null}
              <Field label="Your name" value={f.name} onChangeText={set('name')} autoComplete="name" maxLength={100} />
              <Field label="Your email" value={f.email} onChangeText={set('email')} autoComplete="email" maxLength={200} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
              {send.msg ? <Said ok={false}>{send.msg.text}</Said> : null}
              <Button kind="accent" title="See how to pay" busy={send.busy} onPress={() => send.run(() => shop.giftDo('ask', { ...rest, dollars: dollars === 'own' ? own.trim() : dollars }), (d) => { if (d.token) go(`/gift-cards/${d.token}`); })} />
              <P quiet>You pay by Interac e-Transfer. Nothing is charged when you press the button.</P>
            </Card>
          ) : <P>New gift cards are not sold right now. A card you have keeps working.</P>}
          <Balance />
        </Screen>
      ) : null}
    </Loaded>
  );
}

// The site's /gift-cards/[token]: how to pay the card that was asked for, then where it is.
export function GiftCard({ token }: { token: string }) {
  const go = useGo(), { data, err, busy, reload } = useLoad(() => shop.giftAsked(token), [token]), send = useSend();
  const g = data?.card;
  return (
    <Loaded busy={busy} err={err} hasData={!!data} retry={reload}>
      {data && g ? (
        <Screen onRefresh={reload}>
          <H1>Gift card of {cad(g.cents)}</H1>
          <Note kind={g.status === 'active' ? 'ok' : 'warn'}>{`${g.number}. ${data.state}`}</Note>
          {g.status !== 'waiting' ? null : g.etransfer_email ? (
            <Card>
              <H2>Pay by Interac e-Transfer</H2>
              <P>Open your bank app, choose Interac e-Transfer and put these details in.</P>
              <Fact label="Amount (CAD)" value={cad(g.cents)} send={(g.cents / 100).toFixed(2)} />
              <Fact label="Address to send to" value={g.etransfer_email} />
              <Fact label="Message" value={g.number} />
              {g.answer ? <><Fact label="Security question" value="Zillions order code" /><Fact label="Security answer" value={g.answer} /><P>Your bank asks for a security question and its answer. We need that answer to accept your payment. Keep it out of the message.</P></> : null}
              {send.msg ? <Said ok={false}>{send.msg.text}</Said> : null}
              {g.said_at ? null : <Button kind="accent" title="I sent the e-Transfer" busy={send.busy} onPress={() => send.run(() => shop.giftDo('said', { token }), () => { success(); reload(); })} />}
            </Card>
          ) : <P>Write to {g.contact ?? 'us'} with {g.number} and we send you a way to pay. Nothing has been charged.</P>}
          <Button kind="quiet" title="Gift cards" onPress={() => go('/gift-cards')} />
          <Button kind="quiet" title="Ask us about this card" onPress={() => go('/contact')} />
        </Screen>
      ) : null}
    </Loaded>
  );
}
