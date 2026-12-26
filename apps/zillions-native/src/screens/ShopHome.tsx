import { useCallback } from 'react';
import { View } from 'react-native';
import { money } from '../api';
import type { ShopHome as Home, ShopJob } from '../portal-api';
import { portal } from '../portal-session';
import { useGo } from '../nav';
import { SHOP_JOB_STATUS, SHOP_STATUS, canPrint, isSourcing, shopIssue } from '../portal-labels';
import { Loaded, longDay, PullList, useLoad } from '../portal-ui';
import { Badge, Button, Card, H1, H2, P, Row, Screen } from '../ui';
import { space } from '../theme';

/** A signed-in person who is not on any active shop's member list (site: NotMember). */
export function NotMember({ email }: { email: string }) {
  const go = useGo();
  return (
    <Screen>
      <H1>No print shop on this email</H1>
      <P quiet>{email} is not a member of an approved print shop.</P>
      <P>Applied already? We email you as soon as your shop is approved. Want to join?</P>
      <Button title="Apply as a print shop" onPress={() => go('/for-print-shops')} />
      <P>Signed in with another email before? Sign out in Settings and use the address your shop gave us.</P>
    </Screen>
  );
}

/** The shop's home and its member, for every shop screen. */
export function useShop() {
  const fn = useCallback(() => portal.shopHome(), []);
  return useLoad(fn);
}

const DONE = ['shipped', 'delivered', 'cancelled'];
// The shop's home: what to set up first, then the jobs (open first, newest first) and what is owed (site: /shop).
export function ShopHome() {
  const go = useGo();
  const { data, err, load, copy } = useShop();
  const home: Home | null = data?.home ?? null;
  if (data && !home) return <NotMember email={data.email} />;
  const s = home?.shop;
  const open = home?.jobs.filter((j) => !DONE.includes(j.status)) ?? [];
  const setup: Array<[boolean, string, string]> = home && !copy ? [
    [s!.capabilities.length > 0 && home.rates.length > 0 && !!s!.address?.line1, 'Add your methods, rates and delivery address', '/shop/profile'],
    [!!s!.agreement_signed_at, 'Sign the partner agreement', '/shop/agreement'],
    [!!home.payout_account?.payouts_enabled || home.bank_added, 'Add your bank account', '/shop/payouts']
  ] : [];
  const owed = home?.payouts.filter((p) => ['pending', 'held', 'sending'].includes(p.status)).reduce((a, p) => a + p.amount_cents, 0) ?? 0;
  const rows = home ? [...home.jobs].sort((a, b) => Number(DONE.includes(a.status)) - Number(DONE.includes(b.status))) : null;
  return (
    <Loaded ready={!!data} err={err} load={load}>
      <PullList<ShopJob>
        title={s?.name ?? 'Jobs'} rows={rows} load={load} rowKey={(j) => j.id}
        match={(j, q) => `${j.number} ${j.item}`.toLowerCase().includes(q)}
        filters={[{ id: 'open', label: 'Open jobs', keep: (j) => !DONE.includes(j.status) }, { id: 'ready', label: 'Ready to print', keep: canPrint }, { id: 'done', label: 'Shipped', keep: (j) => DONE.includes(j.status) }]}
        empty={{ title: 'No jobs yet', body: 'They arrive here and by email.' }}
        header={s ? (
          <View style={{ gap: space.m }}>
            <P quiet>{SHOP_STATUS[s.status] ?? s.status}. New jobs arrive here with the blanks shipped to you. Mark each step so the customer and our team see where it is.</P>
            {setup.some(([d]) => !d) ? (
              <Card>
                <H2>Set up your shop</H2>
                {setup.map(([d, t, href]) => <Row key={href} title={t} badge={<Badge kind={d ? 'ok' : 'warn'}>{d ? 'Done' : 'To do'}</Badge>} onPress={() => go(href)} />)}
                {s.status === 'approved' ? <P quiet>Your shop goes live as soon as the agreement is signed and your rates and address are in.</P> : null}
              </Card>
            ) : null}
            <Card><P>Open jobs: {open.length}</P><P>Pieces in hand: {s.open_pieces} of {s.capacity_per_day} a day</P>{copy ? null : <P>Scheduled to you: {money(owed)}</P>}</Card>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
              <Button kind="quiet" title="Payments" onPress={() => go('/shop/payouts')} /><Button kind="quiet" title="Statements" onPress={() => go('/shop/statements')} />
              <Button kind="quiet" title="Referrals" onPress={() => go('/shop/referrals')} /><Button kind="quiet" title="Guide" onPress={() => go('/shop/guide')} />
            </View>
          </View>
        ) : null}
        render={(j) => (
          <Card label={`Job ${j.number}, ${SHOP_JOB_STATUS[j.status] ?? j.status}`} onPress={() => go(`/shop/jobs/${j.id}`)}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s }}>
              <P bold>Job {j.number}</P><Badge kind={j.status === 'cancelled' ? 'bad' : DONE.includes(j.status) ? 'ok' : 'accent'}>{SHOP_JOB_STATUS[j.status] ?? j.status}</Badge>
              {j.issue ? <Badge kind={isSourcing(j.issue) ? 'accent' : 'bad'}>{shopIssue(j.issue)}</Badge> : null}
              {canPrint(j) ? <Badge kind="ok">Ready to print</Badge> : null}
            </View>
            <P quiet>{j.item}</P>
            <P quiet>{j.ship_due ? `Ship by ${longDay(j.ship_due)}. ` : ''}{j.status === 'cancelled' || j.payout_cents === undefined ? '' : `You are paid ${money(j.payout_cents)}.`}</P>
          </Card>
        )} />
    </Loaded>
  );
}
