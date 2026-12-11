import { useState } from 'react';
import { cad, shop, useLoad } from '../shop-session';
import { useGo } from '../nav';
import { Loaded } from '../shop-ui';
import { Button, H1, Note, P, Screen } from '../ui';

// The site's /checkout/test-pay: the payment page of test builds (the server only allows it with PAYMENTS_FAKE, never in
// production). No card is charged: it settles the order the way a real payment does.
export function TestPay({ q_token }: { q_token?: string }) {
  const go = useGo(); const t = q_token ?? '';
  const { data: p, err, busy, reload } = useLoad(() => shop.order(t), [t]);
  const [msg, setMsg] = useState<string | null>(null); const [work, setWork] = useState(false);
  async function run(outcome: 'pay' | 'fail') {
    setWork(true); setMsg(null);
    const r = await shop.testPay(t, outcome);
    setWork(false);
    if (!r.ok) setMsg(r.error); else if (outcome === 'fail') go('/cart'); else go(`/order/${t}`);
  }
  return (
    <Loaded busy={busy} err={err} hasData={!!p} retry={reload}>
      {p ? (
        <Screen>
          <H1>Test payment</H1>
          {p.mode !== 'test' ? <Note kind="bad">Test payments are not available here.</Note> : <P>Order {p.order.number}, total {cad(p.order.total_cents)}. No card is charged on this page.</P>}
          {msg ? <Note kind="bad">{msg}</Note> : null}
          {p.mode === 'test' ? <><Button kind="accent" title="Pay" busy={work} onPress={() => run('pay')} /><Button kind="quiet" title="Decline" disabled={work} onPress={() => run('fail')} /></> : null}
        </Screen>
      ) : null}
    </Loaded>
  );
}
