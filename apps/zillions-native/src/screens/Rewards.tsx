import { withPostal } from '../postal';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { money } from '../api';
import { portal } from '../portal-session';
import { useGo } from '../nav';
import { Loaded, longDay, Msg, num, Pick, Pull, useAct, useLoad } from '../portal-ui';
import { Button, Card, Field, H1, H2, Note, P, Pair } from '../ui';
import { space } from '../theme';

const SIZES: Array<[string, string]> = [['', 'Not clothing'], ['S', 'S'], ['M', 'M'], ['L', 'L'], ['XL', 'XL'], ['2XL', '2XL']];
// Zillions Rewards as the site's page: tier and points, using points (a code for checkout), the friend code, merch kits,
// the birthday, the tiers and the history (site: /account/rewards).
export function Rewards() {
  const go = useGo(); const redeem = useAct(); const kitAct = useAct(); const bday = useAct();
  const fn = useCallback(async () => {
    const [r, k] = await Promise.all([portal.rewardsFull(), portal.kits()]);
    return r.ok ? (k.ok ? { ok: true as const, data: { r: r.data, k: k.data } } : k) : r;
  }, []);
  const { data, err, load } = useLoad(fn);
  const [points, setPoints] = useState(''); const [kit, setKit] = useState(''); const [size, setSize] = useState('');
  const [addr, setAddr] = useState({ line1: '', city: '', province: '', postal_code: '' }); const [birthday, setBirthday] = useState('');
  useEffect(() => {
    if (!data) return;
    setPoints((p) => p || String(Math.floor(data.r.balance / 100) * 100 || data.r.rules.min_redeem));
    const a = data.k.kits.address; if (a) setAddr({ line1: a.line1 ?? '', city: a.city ?? '', province: a.province ?? '', postal_code: a.postal_code ?? '' });
  }, [data]);
  const r = data?.r; const kits = data?.k.kits; const ref = data?.k.referral;
  const open = r?.codes.filter((c) => !c.used && new Date(c.expires_at) > new Date()) ?? [];
  const affordable = kits?.kits.filter((k) => k.points <= (r?.balance ?? 0)) ?? [];
  return (
    <Loaded ready={!!data} err={err} load={load}>
      <Pull wide onRefresh={load}>
        <H1>Zillions Rewards</H1>
        {r && !r.on ? <Note kind="warn">Rewards are paused. Your points are kept.</Note> : null}
        {r ? (
          <>
            <Pair>
              <>
                <Card>
                  <H2>{r.tier.name}, {num(r.balance)} points to use.</H2>
                  <P quiet>{r.next ? `${num(r.next.needs)} more points in 12 months to reach ${r.next.name}.` : 'You are in our top tier. Thank you.'}</P>
                </Card>
                {r.occasion ? <Note kind="ok">It is {r.occasion.name === 'your birthday' ? 'your birthday week' : `${r.occasion.name} week`}: orders you place now get {r.occasion.pct}% off the products at checkout while you are signed in.</Note> : null}
                <H2>Use your points</H2>
                <P quiet>{r.rules.min_redeem} points or more, in hundreds. 100 points take {money(r.rules.cents_per_100)} off an order. The code is yours for {r.rules.code_days} days; enter it at checkout.</P>
                <Field label="Points" value={points} onChangeText={setPoints} keyboardType="number-pad" />
                <Msg m={redeem.msg} />
                <Button title="Make a code" busy={redeem.busy} onPress={async () => { const x = await redeem.run(() => portal.redeem(Number(points.replace(/[,\s]/g, '')))); if (x.ok) load(); }} />
                {open.map((c) => (
                  <Card key={c.code}>
                    <P>{c.code}: {money(c.value_cents)} off, until {longDay(c.expires_at)}</P>
                    <Button kind="quiet" title="Give it back" onPress={async () => { const x = await redeem.run(() => portal.giveBack(c.code)); if (x.ok) load(); }} />
                  </Card>
                ))}
                {ref?.on ? (
                  <>
                    <H2>Invite a friend</H2>
                    <P quiet>Share your code. A friend who types it at checkout takes {money(ref.friend_cents)} off a first order of {money(ref.min_subtotal_cents)} or more. When that order is delivered you earn {num(ref.points)} points.</P>
                    <Card><H1>{ref.code}</H1></Card>
                    <P quiet>{ref.invited === 0 ? 'No friends have used it yet.' : `${ref.invited} ${ref.invited === 1 ? 'friend has' : 'friends have'} used it. ${num(ref.earned_points)} points earned${ref.waiting ? `, ${ref.waiting} waiting for delivery` : ''}.`}</P>
                  </>
                ) : null}
                {kits ? (
                  <>
                    <H2>Merch kits</H2>
                    <P quiet>Turn points into Zillions merch, mailed to you in Canada. One button: the points come off and we pack it.</P>
                    {kits.kits.map((k) => <Card key={k.code}><P>{k.name}</P><P quiet>{k.description}</P><P>{num(k.points)} points{k.points > r.balance ? `, ${num(k.points - r.balance)} to go` : ''}</P></Card>)}
                    {affordable.length > 0 ? (
                      <Card>
                        <Pick label="Kit" value={kit} options={affordable.map((k) => [k.code, `${k.name} (${num(k.points)} points)`] as [string, string])} onChange={setKit} />
                        <Pick label="Size, for clothing" value={size} options={SIZES} onChange={setSize} />
                        <Field label="Street address" value={addr.line1} onChangeText={(v) => setAddr({ ...addr, line1: v })} autoComplete="address-line1" />
                        <Field label="Postal code" value={addr.postal_code} onChangeText={(v) => setAddr(withPostal(addr, v))} autoCapitalize="characters" autoComplete="postal-code" />
                        <Field label="City" value={addr.city} onChangeText={(v) => setAddr({ ...addr, city: v })} autoComplete="address-line2" />
                        <Field label="Province" value={addr.province} onChangeText={(v) => setAddr({ ...addr, province: v })} maxLength={2} autoCapitalize="characters" />
                        <Msg m={kitAct.msg} />
                        <Button title="Send me this kit" busy={kitAct.busy} onPress={async () => { if (!kit) { kitAct.setMsg({ kind: 'bad', text: 'Choose a kit.' }); return; } const x = await kitAct.run(() => portal.kit({ kit, size, ...addr })); if (x.ok) load(); }} />
                      </Card>
                    ) : <P quiet>Keep earning: the first kit is yours at {num(kits.kits.length ? Math.min(...kits.kits.map((k) => k.points)) : 0)} points.</P>}
                    {kits.requests.map((q, i) => <P key={i} quiet>{longDay(q.at)}: {q.name}, {q.status === 'sent' ? 'mailed' : 'being packed'}</P>)}
                  </>
                ) : null}
              </>
              <>
                <H2>Your birthday</H2>
                {r.birthday ? <P quiet>On file: {longDay(r.birthday).replace(/,.*$/, '')}. You get birthday points on the day{r.ladder.some((t) => t.occasion_pct > 0) ? `, and Platinum and Black get a discount on orders within ${r.rules.birthday_window_days} days of it` : ''}.</P> : (
                  <>
                    <Field label="Date of birth (YYYY-MM-DD)" value={birthday} onChangeText={setBirthday} keyboardType="numbers-and-punctuation" maxLength={10} />
                    <Msg m={bday.msg} />
                    <Button title="Save my birthday" busy={bday.busy} onPress={async () => { const x = await bday.run(() => portal.birthday(birthday)); if (x.ok) load(); }} />
                  </>
                )}
                <H2>Tiers</H2>
                <P quiet>Your tier counts the points earned in the last 12 months. Using points never lowers it. The birthday and holiday discounts never add up with each other or with a promo code: the bigger one is used.</P>
                {r.ladder.map((t) => (
                  <Card key={t.code}>
                    <P>{t.name}{t.code === r.tier.code ? ' (you)' : ''}</P>
                    <P quiet>{num(t.min_points)} points in 12 months</P>
                    <View style={{ gap: space.xs }}>{t.perks.map((p) => <P key={p} quiet>• {p}</P>)}</View>
                  </Card>
                ))}
                <P quiet>More ways to earn: {r.ways.map((w) => `${w.label.toLowerCase()} (${w.points} points)`).join(', ')}. Points end after {r.rules.expire_months} months without an order; we email you a month before.</P>
                <H2>History</H2>
                {r.history.length === 0 ? <P quiet>No points yet. Every delivered order earns a point a dollar of products.</P> : r.history.map((h, i) => <P key={i} quiet>{longDay(h.at)}: {h.label}, {h.points > 0 ? '+' : ''}{num(h.points)}</P>)}
                <Button kind="quiet" title="Your orders" onPress={() => go('/account/orders')} />
              </>
            </Pair>
          </>
        ) : null}
      </Pull>
    </Loaded>
  );
}
