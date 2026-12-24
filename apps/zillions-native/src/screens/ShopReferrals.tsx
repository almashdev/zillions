import { useCallback } from 'react';
import { Share } from 'react-native';
import { money } from '../api';
import type { Referrals } from '../portal-api';
import { portal } from '../portal-session';
import { useGo } from '../nav';
import { REWARD_STATUS } from '../portal-labels';
import { Loaded, PullList, useLoad } from '../portal-ui';
import { Badge, Button, Card, H2, P } from '../ui';
import { NotMember } from './ShopHome';

// The shop's referral link and the shops that joined through it, with where each reward stands (site: /shop/referrals).
export function ShopReferrals() {
  const go = useGo();
  const fn = useCallback(() => portal.referrals(), []);
  const { data: r, err, load } = useLoad(fn);
  if (err?.code === 'refused') return <NotMember email="" />;
  return (
    <Loaded ready={!!r} err={err} load={load}>
      <PullList<Referrals['rows'][number]>
        title="Referrals" rows={r?.rows ?? null} load={load} rowKey={(x) => x.id} match={(x, q) => x.shop.toLowerCase().includes(q)}
        filters={[{ id: 'due', label: 'Due to pay', keep: (x) => x.status === 'due' }, { id: 'waiting', label: 'Waiting', keep: (x) => x.status === 'waiting' }]}
        empty={{ title: 'No shops yet', body: 'No shops have joined through your link yet.' }}
        header={r ? (
          <>
            <P quiet>Know a print shop that would like more work? Send them your link. Once we approve them and they ship {r.after_jobs === 1 ? 'their first job' : `their first ${r.after_jobs} jobs`}, you earn {money(r.reward_cents)}.</P>
            {r.enabled ? (
              <Card>
                <H2>Your link</H2><P>{r.link}</P>
                <P quiet>Share it by email or text. The shop applies on our print shop page, and the application is tied to you.</P>
                <Button title="Share my link" onPress={() => Share.share({ message: r.link })} />
              </Card>
            ) : <Card><H2>Referrals are paused</H2><P>We are not taking referrals right now. Shops you referred before still earn their reward.</P></Card>}
            <Button kind="quiet" title="Questions about a reward? Read the guide" onPress={() => go('/shop/guide')} />
          </>
        ) : null}
        render={(x) => (
          <Card>
            <P bold>{x.shop}</P><Badge>{REWARD_STATUS[x.status] ?? x.status}</Badge>
            <P quiet>{money(x.amount_cents)}. {x.status === 'waiting' ? `${x.jobs_shipped} of ${x.after_jobs} jobs shipped.` : x.status === 'due' ? 'We send it within 7 days.' : x.reference ? `Reference ${x.reference}.` : ''}</P>
          </Card>
        )} />
    </Loaded>
  );
}
