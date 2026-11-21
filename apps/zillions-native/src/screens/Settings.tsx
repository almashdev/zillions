import { useEffect, useState } from 'react';
import { Linking, ScrollView, Switch, Text, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { hhmm, type Choices } from '../api';
import { api, biometricOn, setBiometric, setToken, SITE } from '../session';
import { turnOffAlerts, turnOnAlerts } from '../push';
import { Button, Card, H1, Note, P, Screen, Skeleton, success, useTheme } from '../ui';
import { space } from '../theme';

const CH: Record<string, string> = { email: 'Email', push: 'Alert', text: 'Text' };
const CADENCE = [['instant', 'At once'], ['daily', 'Daily digest'], ['weekly', 'Weekly digest']] as const;
// The same choices as the site's Notifications page: topic by channel, quiet hours, at once or as a digest. Locked
// topics (sign-in, receipts, terms) stay on and say so.
export function Settings({ signedOut }: { signedOut: () => void }) {
  const { c } = useTheme();
  const [p, setP] = useState<Choices | null>(null); const [bio, setBio] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null); const [busy, setBusy] = useState(false);
  useEffect(() => { api.notifications().then((r) => (r.ok ? setP(r.data) : setMsg({ kind: 'bad', text: r.error }))); biometricOn().then(setBio); }, []);
  const flip = (topic: string, ch: string) => setP((x) => x && { ...x, topics: x.topics.map((t) => (t.topic === topic && !t.locked ? { ...t, on: { ...t.on, [ch]: t.on[ch] === false } } : t)) });
  async function save() {
    if (!p) return;
    setBusy(true);
    const topics = Object.fromEntries(p.topics.map((t) => [t.topic, { email: t.on.email !== false, push: t.on.push !== false, text: t.on.text !== false }]));
    const r = await api.saveNotifications({ topics, cadence: p.profile.cadence, quiet_on: p.profile.quiet_on, quiet_from: hhmm(p.profile.quiet_from), quiet_until: hhmm(p.profile.quiet_until) });
    setBusy(false);
    setMsg(r.ok ? { kind: 'ok', text: 'Saved. Sign-in, receipts, order confirmations and terms always come at once.' } : { kind: 'bad', text: r.error });
    if (r.ok) { setP(r.data); success(); }
  }
  return (
    <ScrollView>
      <Screen>
        <H1>Settings</H1>
        <Card>
          <P>Phone alerts</P>
          <Button title="Turn alerts on" onPress={async () => { const r = await turnOnAlerts(); setMsg({ kind: r.ok ? 'ok' : 'bad', text: r.message }); }} />
          <Button kind="quiet" title="Stop alerts on this phone" onPress={async () => { await turnOffAlerts(); setMsg({ kind: 'ok', text: 'Alerts are off for this phone.' }); }} />
        </Card>
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m }}>
            <Text style={{ flex: 1, fontSize: 16, color: c.text }}>Unlock with Face ID or fingerprint</Text>
            <Switch value={bio} onValueChange={async (v) => { if (await setBiometric(v)) setBio(v); }} accessibilityLabel="Unlock with Face ID or fingerprint" />
          </View>
        </Card>
        <Card>
          <P>What we send you</P>
          {p === null ? <Skeleton rows={3} height={40} /> : (
            <>
              {p.topics.map((t) => (
                <View key={t.topic} style={{ gap: space.xs }}>
                  <Text style={{ fontSize: 16, fontWeight: '600', color: c.text }}>{t.label}{t.locked ? ' (always on)' : ''}</Text>
                  <Text style={{ fontSize: 13, color: c.text2 }}>{t.hint}</Text>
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
              <P quiet>How often</P>
              {CADENCE.map(([v, l]) => (
                <View key={v} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m }}>
                  <Text style={{ flex: 1, fontSize: 16, color: c.text }}>{l}</Text>
                  <Switch value={p.profile.cadence === v} onValueChange={() => setP({ ...p, profile: { ...p.profile, cadence: v } })} accessibilityLabel={l} />
                </View>
              ))}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m }}>
                <Text style={{ flex: 1, fontSize: 16, color: c.text }}>No texts or phone alerts from {hhmm(p.profile.quiet_from)} to {hhmm(p.profile.quiet_until)}</Text>
                <Switch value={p.profile.quiet_on} onValueChange={(v) => setP({ ...p, profile: { ...p.profile, quiet_on: v } })} accessibilityLabel="Quiet hours" />
              </View>
            </>
          )}
          <Button title="Save my choices" onPress={save} busy={busy} disabled={!p} />
        </Card>
        {msg ? <Note kind={msg.kind}>{msg.text}</Note> : null}
        <Card>
          <Button kind="quiet" title="Zillions team: open the staff portal" onPress={() => WebBrowser.openBrowserAsync(`${SITE}/sso/start?next=/staff`)} />
          <Button kind="quiet" title="Print shops: open your portal" onPress={() => WebBrowser.openBrowserAsync(`${SITE}/shop`)} />
          <Button kind="quiet" title="Delete my account" onPress={() => Linking.openURL(`${SITE}/account/updates`)} />
          <Button kind="quiet" title="Sign out" onPress={async () => { await turnOffAlerts().catch(() => {}); await api.signOut(); await setToken(null); signedOut(); }} />
        </Card>
      </Screen>
    </ScrollView>
  );
}
