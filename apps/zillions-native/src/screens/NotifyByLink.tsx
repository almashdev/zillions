import { useEffect, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { hhmm } from '../api';
import type { NotifyView } from '../shop-api';
import { shop, useLoad } from '../shop-session';
import { Loaded, useSend } from '../shop-ui';
import { Button, Card, Field, H1, Note, P, Screen, success, useTheme } from '../ui';
import { font, space } from '../theme';

const CH: Record<string, string> = { email: 'Email', push: 'Phone alert', text: 'Text' };
const CADENCE = [['instant', 'At once'], ['daily', 'One email a day'], ['weekly', 'One email a week (Monday)']] as const;
const WHO: Record<string, string> = { customer: 'Your account', shop: 'Your print shop', partner: 'Your partner account', investor: 'Your investor account', staff: 'Your staff account' };

// The site's /notifications/[token]: opened from the link at the foot of any email, without signing in. It opens these
// choices only, never an order, a payment or an account.
export function NotifyByLink({ token }: { token: string }) {
  const { c } = useTheme();
  const { data, err, busy, reload } = useLoad(() => shop.notifyView(token), [token]);
  const [p, setP] = useState<NotifyView | null>(null); const send = useSend();
  const [qf, setQf] = useState('22:00'); const [qu, setQu] = useState('08:00');
  useEffect(() => { if (data) { setP(data); setQf(hhmm(data.profile.quiet_from)); setQu(hhmm(data.profile.quiet_until)); } }, [data]);
  const flip = (topic: string, ch: string) => setP((x) => x && { ...x, topics: x.topics.map((t) => (t.topic === topic && !t.locked ? { ...t, on: { ...t.on, [ch]: t.on[ch] === false } } : t)) });
  const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
  const save = () => { if (!p) return; if (!TIME.test(qf) || !TIME.test(qu)) { send.setMsg({ kind: 'bad', text: 'Write the quiet hours as HH:MM, like 21:00.' }); return; } return send.run(() => shop.notifySave(token, { topics: Object.fromEntries(p.topics.map((t) => [t.topic, { email: t.locked || t.on.email !== false, push: t.locked || t.on.push !== false, text: t.locked || t.on.text !== false }])), cadence: p.profile.cadence, quiet_on: p.profile.quiet_on, quiet_from: qf, quiet_until: qu }),
    (d) => { setP(d); success(); send.setMsg({ kind: 'ok', text: 'Saved.' }); }); };
  return (
    <Loaded busy={busy} err={err} hasData={!!p || !!data} retry={reload}>
      {p ? (
        <Screen>
          <H1>What we send you</H1>
          <P>Choose what reaches you by email, text and phone alert. Every update also shows in your account.</P>
          <Card>
            <P>{WHO[p.audience] ?? 'Your choices'}</P>
            {p.topics.map((t) => (
              <View key={t.topic} style={{ gap: space.xs }}>
                <Text style={{ fontSize: 16, fontFamily: font.bodyBold, color: c.text }}>{t.label}</Text>
                <Text style={{ fontSize: 13, color: c.text2 }}>{t.hint}{t.locked ? ' Always on: we must be able to reach you about this.' : ''}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.l }}>
                  {t.channels.map((ch) => (
                    <View key={ch} style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
                      <Switch value={t.locked || t.on[ch] !== false} disabled={t.locked} onValueChange={() => flip(t.topic, ch)} accessibilityLabel={`${t.label} by ${(CH[ch] ?? ch).toLowerCase()}`} />
                      <Text style={{ color: c.text2 }}>{CH[ch] ?? ch}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ))}
            <P>How often</P>
            {CADENCE.map(([v, l]) => (
              <View key={v} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m }}>
                <Text style={{ flex: 1, fontSize: 16, color: c.text }}>{l}</Text>
                <Switch value={p.profile.cadence === v} onValueChange={() => setP({ ...p, profile: { ...p.profile, cadence: v } })} accessibilityLabel={l} />
              </View>
            ))}
            <P quiet>A digest holds the emails you may switch off. Receipts, security notices and anything urgent still come at once.</P>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m }}>
              <Text style={{ flex: 1, fontSize: 16, color: c.text }}>Quiet hours (Toronto time): no texts or phone alerts</Text>
              <Switch value={p.profile.quiet_on} onValueChange={(v) => setP({ ...p, profile: { ...p.profile, quiet_on: v } })} accessibilityLabel="Quiet hours" />
            </View>
            <Field label="From (HH:MM)" value={qf} onChangeText={setQf} maxLength={5} keyboardType="numbers-and-punctuation" />
            <Field label="Until (HH:MM)" value={qu} onChangeText={setQu} maxLength={5} keyboardType="numbers-and-punctuation" />
            <P quiet>What waits is sent when quiet hours end. A security notice is never held.</P>
            {send.msg ? <Note kind={send.msg.kind}>{send.msg.text}</Note> : null}
            <Button kind="accent" title="Save my choices" busy={send.busy} onPress={save} />
          </Card>
        </Screen>
      ) : null}
    </Loaded>
  );
}
