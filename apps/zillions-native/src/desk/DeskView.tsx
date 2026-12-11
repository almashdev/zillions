import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, View } from 'react-native';
import { PullActionsList } from '@almash/kit/native-app/PullActions';
import type { Desk } from '../desk';
import { Button, Card, Empty, Enter, Field, H1, Note, P, Screen, Skeleton, useTheme } from '../ui';
import { space, type } from '../theme';
import { useGo } from '../nav';
import { staffApi, startStaffSignIn, useStaffState } from '../staff-session';
import { BlockView } from './Blocks';
import { StaffRestore } from '../screens/StaffRestore';
import { Text } from 'react-native';

/** Signed out: the one button starts the site's two-step sign-in in the phone's browser, which returns here. */
export function StaffSignIn() {
  const { paused } = useStaffState();
  if (paused) return <StaffRestore />;   // a paused person is sent to ask for access back (the site's /staff-restore)
  return (
    <Screen>
      <H1>Zillions staff</H1>
      <P quiet>Sign in with your Almash account and your second step. The sign-in opens in your browser and brings you back here.</P>
      <Button title="Sign in" onPress={startStaffSignIn} />
    </Screen>
  );
}

/** One staff page, as the server describes it (GET /staff/desk): loading, empty, error and offline states, pull to refresh
 *  and search, live updates by polling the same topics the site's Live component watches. */
export function DeskView({ path }: { path: string }) {
  const { me, ready } = useStaffState();
  const go = useGo(); const { c } = useTheme();
  const [desk, setDesk] = useState<Desk | null>(null); const [err, setErr] = useState<{ text: string; offline: boolean } | null>(null);
  const [note, setNote] = useState<string | null>(null); const [search, setSearch] = useState(''); const [showSearch, setShowSearch] = useState(false);
  const seen = useRef<Record<string, number> | null>(null);
  const load = useCallback(async () => {
    const r = await staffApi.desk(path);
    if (r.ok) { setDesk(r.data); setErr(null); } else setErr({ text: r.error, offline: r.code === 'offline' });
  }, [path]);
  useEffect(() => { if (me) Promise.resolve().then(load); }, [me, load]);
  // live: ask the topic versions; refetch only when a topic this page shows has moved (2 s on the site; 4 s here, paused in the background)
  useEffect(() => {
    if (!me || !desk?.live?.length) return;
    const topics = desk.live;
    let stop = false;
    const t = setInterval(async () => {
      if (stop || AppState.currentState !== 'active') return;
      const r = await staffApi.live();
      if (!r.ok) return;
      if (seen.current && topics.some((k) => (r.data[k] ?? 0) !== (seen.current![k] ?? 0))) void load();
      seen.current = r.data;
    }, 4000);
    return () => { stop = true; clearInterval(t); };
  }, [me, desk?.live, load]);
  if (!ready) return <Screen><Skeleton rows={4} /></Screen>;
  if (!me) return <StaffSignIn />;
  if (!desk) {
    if (err) return <Screen><H1>Not loaded</H1><Note kind="bad">{err.text}</Note><Button title="Try again" onPress={load} />{err.offline ? <P quiet>You are offline. Your last pages stay here until the signal is back.</P> : null}</Screen>;
    return <Screen><Skeleton rows={5} /></Screen>;
  }
  const hasSearch = desk.blocks.some((b) => b.t === 'list' && b.search);
  const ctx = { path, done: (m: string) => { setNote(m); void load(); }, search };
  return (
    <PullActionsList
      data={desk.blocks}
      keyExtractor={(_, i) => String(i)}
      onRefresh={load}
      onAction={(id) => { if (id === 'menu') go('/staff'); else void load(); }}
      actions={[{ id: 'refresh', label: 'Refresh' }, { id: 'menu', label: 'Today' }]}
      hasSearch={hasSearch}
      onSearch={() => setShowSearch(true)}
      contentContainerStyle={{ padding: space.l, gap: space.m, backgroundColor: c.bg }}
      style={{ backgroundColor: c.bg }}
      header={
        <View style={{ padding: space.l, gap: space.s, backgroundColor: c.bg }}>
          {desk.up ? <Button kind="quiet" title="Back" onPress={() => go(desk.up!)} /> : null}
          {desk.kicker ? <Text style={{ color: c.text2, fontSize: type.small }}>{desk.kicker}</Text> : null}
          <H1>{desk.title}</H1>
          {desk.purpose ? <P quiet>{desk.purpose}</P> : null}
          {desk.chips?.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{desk.chips.map((x) => <Button key={x.path} kind={x.on ? 'primary' : 'quiet'} title={x.label} onPress={() => go(x.path)} />)}</View> : null}
          {showSearch || search ? <Field label="Search" value={search} onChangeText={setSearch} autoCapitalize="none" /> : null}
          {note ? <Note kind="ok">{note}</Note> : null}
          {err ? <Note kind="bad">{err.offline ? 'You are offline. This is the last page that loaded.' : err.text}</Note> : null}
        </View>
      }
      ListEmptyComponent={<Empty title="Nothing here" />}
      renderItem={({ item, index }) => <Enter index={index}><BlockView b={item} ctx={ctx} /></Enter>}
    />
  );
}
