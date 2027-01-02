import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, View } from 'react-native';
import { useFrame } from '../frame';
import { stay } from '../stay';
import { useBarAct } from '@almash/kit/native-app/bar';
import { PullActionsList } from '@almash/kit/native-app/PullActions';
import { besides, blockKeys, startCase, type Desk } from '../desk';
import { Button, Chips, Cols, Empty, Enter, Field, H1, Kicker, Note, P, Screen, Skeleton, useLatest, useTheme, Said } from '../ui';
import { radius, space } from '../theme';
import { useGo, useOnShow, useShown } from '../nav';
import { useBack } from '../net-session';
import { staffApi, startStaffSignIn, useStaffState } from '../staff-session';
import { useSaved } from '../uploads';
import { BlockView, onPage } from './Blocks';
import { StaffRestore } from '../screens/StaffRestore';

/** Signed out: the one button starts the site's two-step sign-in in the phone's browser, which returns here. */
export function StaffSignIn() {
  const { paused, late, again } = useStaffState();
  if (paused) return <StaffRestore />;   // a paused person is sent to ask for access back (the site's /staff-restore)
  if (late) return <Screen><H1>Zillions staff</H1><Note kind="warn">You are signed in, but your account did not load. Check your connection.</Note><Button title="Try again" onPress={again} /></Screen>;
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
  const go = useGo(); const { c } = useTheme(); const { wide } = useFrame(); const shown = useShown();
  const [desk, setDesk] = useState<Desk | null>(null); const [err, setErr] = useState<{ text: string; offline: boolean } | null>(null);
  const [note, setNote] = useState<{ text: string; over: boolean } | null>(null); const [search, setSearch] = useState(''); const [showSearch, setShowSearch] = useState(false);
  const seen = useRef<Record<string, number> | null>(null);
  // the answer to a button low on a long page stands over the page: at its top nobody would see it
  const deep = useRef(false);
  useEffect(() => { if (!note?.over) return; const t = setTimeout(() => setNote(null), 6000); return () => clearTimeout(t); }, [note]);
  const load = useCallback(async () => {
    const r = await staffApi.desk(path);
    if (r.ok) { setDesk(r.data); setErr(null); } else setErr({ text: r.error, offline: r.code === 'offline' });
  }, [path]);
  const again = useLatest(async () => { if (me) await load(); });
  useEffect(() => { if (me) Promise.resolve().then(load); }, [me, load]);
  useBack(again); useOnShow(again);
  useSaved('proof:', again);   // a proof that went behind the person has arrived: the page shows it
  useEffect(() => { if (shown) onPage(path); }, [path, shown]);
  // live: ask the topic versions; refetch only when a topic this page shows has moved (2 s on the site; 4 s here, paused in the background)
  useEffect(() => {
    if (!me || !shown || !desk?.live?.length) return;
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
  }, [me, shown, desk?.live, load]);
  useBarAct('page', desk ? { label: 'Refresh', onPress: () => { void again(); } } : null);
  if (!ready) return <Screen><Skeleton rows={4} /></Screen>;
  if (!me) return <StaffSignIn />;
  if (!desk) {
    if (err) return <Screen><H1>Not loaded</H1><Note kind="bad">{err.text}</Note><Button title="Try again" onPress={load} /></Screen>;
    return <Screen><Skeleton rows={5} /></Screen>;
  }
  const hasSearch = desk.blocks.some((b) => b.t === 'list' && b.search && b.rows.length > 5) && !desk.blocks.some((b) => b.t === 'search');
  const lines = besides(desk.blocks), lineKeys = blockKeys(lines.map((l) => (l[0]!.t === 'card' || l[0]!.t === 'form' ? { t: 'card', title: 'side by side', blocks: [] } : l[0]!)));
  const ctx = { path, done: (m: string) => { setNote({ text: m, over: deep.current }); void load(); }, search, hasSearch };
  return (
    <PullActionsList
      renderScrollComponent={stay}
      data={lines}
      keyExtractor={(_, i) => lineKeys[i]!}
      onRefresh={again}
      keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
      onAction={(id) => { if (id === 'menu') go('/staff'); else void again(); }}
      actions={[{ id: 'refresh', label: 'Refresh' }, { id: 'menu', label: 'Today' }]}
      hasSearch={hasSearch}
      deep={deep}
      over={note?.over ? <Pressable accessible={false} onPress={() => setNote(null)} style={{ padding: space.m, borderRadius: radius.inner, borderWidth: 1, borderColor: c.text, backgroundColor: c.card }}><Said ok>{note.text}</Said></Pressable> : null}
      onSearch={() => setShowSearch(true)}
      contentContainerStyle={{ padding: space.l, paddingBottom: space.xxl, gap: space.l, width: '100%', maxWidth: wide, alignSelf: 'center' }}
      style={{ backgroundColor: c.bg }}
      header={
        <View style={{ gap: space.m }}>
          {desk.kicker ? <Kicker>{desk.kicker}</Kicker> : null}
          <H1>{desk.title}</H1>
          {desk.purpose ? <P quiet>{desk.purpose}</P> : null}
          {desk.chips?.length ? <Chips label="Pages" options={desk.chips.map((x) => ({ value: x.path, label: startCase(x.label) }))} value={desk.chips.find((x) => x.on)?.path} onChange={go} /> : null}
          {hasSearch || showSearch || search ? <Field label="Search" value={search} onChangeText={setSearch} autoCapitalize="none" /> : null}
          {note && !note.over ? <Said ok>{note.text}</Said> : null}
          {err && !err.offline ? <Note kind="bad">{err.text}</Note> : null}
        </View>
      }
      ListEmptyComponent={<Empty title="Nothing here" />}
      renderItem={({ item, index }) => { const keys = blockKeys(item); return <Enter index={index}><Cols pack one={item.length === 1} items={item} gap={space.l} id={(_, i) => keys[i]!} render={(b) => <BlockView b={b} ctx={ctx} />} /></Enter>; }}
    />
  );
}
