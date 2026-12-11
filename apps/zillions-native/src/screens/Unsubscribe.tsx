import { useGo } from '../nav';
import { shop, useLoad } from '../shop-session';
import { Loaded } from '../shop-ui';
import { Button, H1, P, Screen } from '../ui';

// The site's /unsubscribe: one click from a marketing email. The link's token withdraws Zillions marketing consent for
// that address; emails about an order still arrive.
export function Unsubscribe({ q_t }: { q_t?: string }) {
  const go = useGo();
  const { data, err, busy, reload } = useLoad(() => shop.unsubscribe(q_t ?? ''), [q_t]);
  return (
    <Loaded busy={busy} err={err && err.code !== 'not_found' ? err : null} hasData={!!data || !!err} retry={reload}>
      <Screen>
        <H1>{data?.done ? 'You are unsubscribed' : 'This link has expired'}</H1>
        <P>{data?.done ? 'You will get no more news and offers from Zillions. Emails about your orders still arrive.' : 'Use the unsubscribe link in a recent Zillions email, or reply to it and we will remove you.'}</P>
        <Button kind="quiet" title="Back to Zillions" onPress={() => go('/')} />
      </Screen>
    </Loaded>
  );
}
