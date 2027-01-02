import { View } from 'react-native';
import { SITE } from '../net-session';
import { openFile } from '../portal-session';
import { shop, useLoad } from '../shop-session';
import { Loaded, useSend } from '../shop-ui';
import { useGo } from '../nav';
import { Button, Card, H1, H2, Note, P, Row, Said, Screen } from '../ui';
import { Fact } from './GiftCards';

// The site's /invoice/[token]: an invoice without an order, opened by the link in its email or by the alert about it. Paid by e-Transfer.
export function Invoice({ token }: { token: string }) {
  const go = useGo(), { data, err, busy, reload } = useLoad(() => shop.invoice(token), [token]), file = useSend();
  const i = data?.invoice;
  return (
    <Loaded busy={busy} err={err} hasData={!!data} retry={reload}>
      {i ? (
        <Screen onRefresh={reload}>
          <H1>Invoice {i.number}</H1>
          <Note kind={i.settled ? 'ok' : 'warn'}>{i.stands}</Note>
          {i.pay ? (
            <Card>
              <H2>Pay {i.pay.amount}</H2>
              {i.pay.to ? <>
                <P>Open your bank app, choose Interac e-Transfer and put these details in. Please send it by {i.pay.due}.</P>
                <Fact label="Amount (CAD)" value={i.pay.amount} send={i.pay.send} />
                <Fact label="Send to" value={i.pay.to} />
                <Fact label="Message" value={i.number ?? ''} />
                {i.pay.answer ? <><Fact label="Security question" value="Zillions invoice code" /><Fact label="Security answer" value={i.pay.answer} /><P>Keep the answer out of the message.</P></> : null}
                <P quiet>You get a receipt by email when it arrives. You can also pay a part now.</P>
              </> : <P>Write to {i.contact ?? 'us'} and we send you a way to pay.</P>}
            </Card>
          ) : null}
          <Card>
            <H2>What it is for</H2>
            {i.lines.map((l, n) => <Row key={n} title={l.what} detail={l.detail} trailing={l.cents} />)}
            <View>{i.totals.map(([k, v]) => <Row key={k} title={k} trailing={v} />)}</View>
            {i.payments.map((p, n) => <P key={n} quiet>{p}</P>)}
            {i.note ? <P>{i.note}</P> : null}
          </Card>
          <Card>{i.facts.map(([k, v]) => <Row key={k} title={k} trailing={v} />)}</Card>
          {file.msg ? <Said ok={false}>{file.msg.text}</Said> : null}
          <Button kind="quiet" title="Save or share the PDF" onPress={async () => { const e = await openFile({ url: `${SITE}/invoice/${i.token}/pdf` }, `invoice-${i.number ?? ''}.pdf`); file.setMsg(e ? { kind: 'bad', text: e } : null); }} />
          <Button kind="quiet" title="Ask us about this invoice" onPress={() => go('/contact')} />
        </Screen>
      ) : null}
    </Loaded>
  );
}
