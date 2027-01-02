import { useCallback, useState } from 'react';
import { Linking } from 'react-native';
import { money } from '../api';
import type { Payouts } from '../portal-api';
import { portal } from '../portal-session';
import { PAYOUT_STATUS } from '../portal-labels';
import { Loaded, longDay, Msg, PullList, useAct, useLoad } from '../portal-ui';
import { Badge, Button, Card, Field, H2, P } from '../ui';
import { NotMember } from './ShopHome';

// What the shop is owed and was paid, and the bank account payments go to (site: /shop/payouts). Each shipped job is one
// payment, sent after the hold days to the verified bank account, or by Interac e-Transfer to the shop's email until then.
export function ShopPayouts() {
  const bankAct = useAct(); const setup = useAct();
  const fn = useCallback(() => portal.shopPayouts(), []);
  const { data: d, err, load } = useLoad(fn);
  const [f, setF] = useState({ holder: '', institution_no: '', transit_no: '', account_no: '' });
  if (err?.code === 'refused') return <NotMember email="" />;
  const owner = d?.role === 'owner'; const bank = d?.bank; const ready = d?.payout_account?.payouts_enabled;
  const set = (k: keyof typeof f) => (t: string) => setF((x) => ({ ...x, [k]: t }));
  async function save() {
    if (f.holder.trim().length < 2) { bankAct.setMsg({ kind: 'bad', text: 'Add the name on the account.' }); return; }
    if (!/^\d{3}$/.test(f.institution_no) || !/^\d{5}$/.test(f.transit_no)) { bankAct.setMsg({ kind: 'bad', text: 'The institution number has 3 digits and the transit number has 5.' }); return; }
    const r = await bankAct.run(() => portal.shopBank(f));
    if (r.ok) { setF({ holder: '', institution_no: '', transit_no: '', account_no: '' }); load(); }
  }
  return (
    <Loaded ready={!!d} err={err} load={load}>
      <PullList<Payouts['payouts'][number]>
        title="Payments" rows={d?.payouts ?? null} load={load} rowKey={(p) => p.reference} match={(p, q) => p.reference.toLowerCase().includes(q)}
        filters={[{ id: 'owed', label: 'Not paid yet', keep: (p) => ['pending', 'held', 'sending'].includes(p.status) }, { id: 'sent', label: 'Sent', keep: (p) => p.status === 'sent' }]}
        empty={{ title: 'No payments yet', body: 'One payment per shipped job, sent to your bank account after the hold days.' }}
        header={d ? (
          <>
            <P quiet>One payment per shipped job, sent to your bank account after the hold days.</P>
            <Card>
              <H2>Bank account for payouts</H2>
              <P>{bank ? `${bank.holder}, account ending ${bank.last4}. ${bank.verified ? 'Verified: payments are deposited here.' : 'We check it with you before payments use it. Until then they come by Interac e-Transfer to your shop email.'}` : 'Add the Canadian bank account your payments go to. Until it is added and checked, they come by Interac e-Transfer to your shop email after the hold days.'}</P>
              {owner ? (
                <>
                  <Field label="Name on the account" value={f.holder} onChangeText={set('holder')} autoComplete="organization" maxLength={120} />
                  <Field label="Institution number (3 digits)" value={f.institution_no} onChangeText={set('institution_no')} keyboardType="number-pad" maxLength={3} />
                  <Field label="Transit number (5 digits)" value={f.transit_no} onChangeText={set('transit_no')} keyboardType="number-pad" maxLength={5} />
                  <Field label="Account number (7 to 12 digits)" value={f.account_no} onChangeText={set('account_no')} keyboardType="number-pad" autoComplete="off" secureTextEntry />
                  <Msg m={bankAct.msg} />
                  <Button title={bank ? 'Replace the bank account' : 'Save the bank account'} busy={bankAct.busy} onPress={save} />
                </>
              ) : <P>Only the shop owner changes the bank account.</P>}
              <P quiet>We keep the number encrypted and show only the last four digits. A new account is checked again before it is used.</P>
            </Card>
            {d.test_provider && owner ? (
              <Card>
                <H2>Payout account (test provider)</H2>
                <P>{ready ? 'Ready. Payments go to your payout account.' : d.payout_account ? `Almost there: ${d.payout_account.currently_due.length === 1 ? '1 detail' : `${d.payout_account.currently_due.length || 'a few'} details`} still needed.` : 'Not set up yet. Payments wait until it is.'}</P>
                <Msg m={setup.msg} />
                <Button title={ready ? 'Update payout details' : 'Set up payouts'} busy={setup.busy} onPress={async () => { const r = await setup.run(() => portal.shopPayoutSetup(), () => 'Saved.'); if (r.ok && r.data.url) Linking.openURL(r.data.url).catch(() => {}); load(); }} />
              </Card>
            ) : null}
          </>
        ) : null}
        render={(p) => <Card><P bold>{p.reference}: {money(p.amount_cents)}</P><Badge>{PAYOUT_STATUS[p.status] ?? p.status}</Badge><P quiet>{longDay(p.sent_at ?? p.eligible_at)}</P></Card>} />
    </Loaded>
  );
}
