import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useGo } from '../nav';
import { hhmm, type Choices as Prefs } from '../api';
import { Choices } from '../shop-ui';
import { dropFiles } from '../uploads';
import { api, biometricOn, forgetCustomer, setBiometric } from '../session';
import { leaveAlerts, turnOffAlerts, turnOnAlerts } from '../push';
import { Button, Card, H1, H2, Note, P, Row, Screen, Skeleton, success, Switch, useTheme, Pair, Said } from '../ui';
import { font, space, type } from '../theme';
import { Toggle } from '../portal-ui';

const CH: Record<string, string> = { email: 'Email', push: 'Alert', text: 'Text' };
const CADENCE = [['instant', 'At once'], ['daily', 'Daily digest'], ['weekly', 'Weekly digest']] as const;
// The same choices as the site's Notifications page: topic by channel, quiet hours, at once or as a digest. Locked
// topics (sign-in, receipts, terms) stay on and say so.
export function Settings() {
  const { c } = useTheme(); const go = useGo();
  const [p, setP] = useState<Prefs | null>(null); const [bio, setBio] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null); const [busy, setBusy] = useState(false); const [leaving, setLeaving] = useState(false);
  const [saved, setSaved] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null); const [bioNote, setBioNote] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => { const r = await api.notifications(); if (r.ok) { setP(r.data); setErr(null); } else setErr(r.error); }, []);
  useEffect(() => { void load(); biometricOn().then(setBio); }, [load]);
  const alerts = async (f: () => Promise<{ ok: boolean; message: string }>) => { const r = await f(); setMsg({ kind: r.ok ? 'ok' : 'bad', text: r.message }); };
  const flip = (topic: string, ch: string) => setP((x) => x && { ...x, topics: x.topics.map((t) => (t.topic === topic && !t.locked ? { ...t, on: { ...t.on, [ch]: t.on[ch] === false } } : t)) });
  async function save() {
    if (!p) return;
    setBusy(true);
    const topics = Object.fromEntries(p.topics.map((t) => [t.topic, { email: t.on.email !== false, push: t.on.push !== false, text: t.on.text !== false }]));
    const r = await api.saveNotifications({ topics, cadence: p.profile.cadence, quiet_on: p.profile.quiet_on, quiet_from: hhmm(p.profile.quiet_from), quiet_until: hhmm(p.profile.quiet_until) });
    setBusy(false);
    setSaved(r.ok ? { kind: 'ok', text: 'Saved. Sign-in, receipts, order confirmations and terms always come at once.' } : { kind: 'bad', text: r.error });
    if (r.ok) { setP(r.data); success(); }
  }
  return (
    <Screen wide onRefresh={load}>
      <H1>Settings</H1>
      <Pair>
        <>
          <Card>
            <H2>Phone alerts</H2>
            <P quiet>A message on this phone when a proof is ready, an order ships or we need you.</P>
            <Button title="Turn alerts on" onPress={() => alerts(turnOnAlerts)} />
            <Button kind="quiet" title="Stop alerts on this phone" onPress={() => alerts(turnOffAlerts)} />
            {msg ? <Said ok={msg.kind === 'ok'}>{msg.text}</Said> : null}
          </Card>
          <Card>
            <Toggle label="Unlock with Face ID or fingerprint" value={bio} onChange={async (v) => { if (await setBiometric(v)) { setBio(v); setBioNote(null); } else setBioNote('Set up Face ID, a fingerprint or a passcode on this phone first, then try again.'); }} />
            {bioNote ? <Note kind="warn">{bioNote}</Note> : null}
          </Card>
        </>
        <>
          <Card>
            <H2>What we send you</H2>
            {p === null ? (err ? <><Note kind="bad">{err}</Note><Button kind="quiet" title="Try again" onPress={load} /></> : <Skeleton rows={3} height={40} />) : (
              <>
                {p.topics.map((t) => (
                  <View key={t.topic} style={{ gap: space.xs }}>
                    <P bold>{t.label}{t.locked ? ' (always on)' : ''}</P>
                    <P quiet>{t.hint}</P>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.l }}>
                      {t.channels.map((ch) => (
                        <View key={ch} style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: 44 }}>
                          <Switch value={t.locked || t.on[ch] !== false} disabled={t.locked} onValueChange={() => flip(t.topic, ch)} accessibilityLabel={`${t.label} by ${(CH[ch] ?? ch).toLowerCase()}`} />
                          <Text style={{ color: c.text, fontFamily: font.body, fontSize: type.body }}>{CH[ch] ?? ch}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                ))}
                <Choices label="How often" options={CADENCE.map(([value, label]) => ({ value, label }))} value={p.profile.cadence} onChange={(v) => setP({ ...p, profile: { ...p.profile, cadence: v } })} />
                <Toggle label={`No texts or phone alerts from ${hhmm(p.profile.quiet_from)} to ${hhmm(p.profile.quiet_until)}`} value={p.profile.quiet_on} onChange={(v) => setP({ ...p, profile: { ...p.profile, quiet_on: v } })} />
              </>
            )}
            {saved ? <Said ok={saved.kind === 'ok'}>{saved.text}</Said> : null}
            <Button title="Save my choices" onPress={save} busy={busy} disabled={!p} />
          </Card>
        </>
      </Pair>
      <Button kind="quiet" title="Sign out" busy={leaving} onPress={async () => { setLeaving(true); await leaveAlerts(); await api.signOut(); await dropFiles('customer'); await forgetCustomer(); go('/'); }} />
      <Row title="Delete my account" onPress={() => go('/account/delete')} />
    </Screen>
  );
}
