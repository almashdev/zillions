import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import type { Block, Run, ScreenDoc } from '../api';
import { api } from '../session';
import { useGo } from '../nav';
import { space, type } from '../theme';
import { Button, Empty, H1, H2, Note, P, Photo, Row, Screen, Skeleton, useTheme } from '../ui';

const seen = new Map<string, ScreenDoc>();   // the last copy of each page this run, shown while a fresh one loads or the phone is offline

function Runs({ runs }: { runs: Run[] }) {
  const { c } = useTheme(); const go = useGo();
  return <Text style={{ fontSize: type.body, lineHeight: 24, color: c.text }}>{runs.map((r, i) => (
    <Text key={i} accessibilityRole={r.href ? 'link' : undefined} onPress={r.href ? () => go(r.href!) : undefined}
      style={{ fontWeight: r.bold ? '700' : '400', ...(r.href ? { color: c.accent, textDecorationLine: 'underline' as const } : {}) }}>{r.text}</Text>
  ))}</Text>;
}

export function BlockView({ b }: { b: Block }) {
  const { c } = useTheme(); const go = useGo();
  switch (b.t) {
    case 'h': return b.level === 1 ? <H1>{b.text}</H1> : <H2>{b.text}</H2>;
    case 'p': return <Runs runs={b.runs} />;
    case 'list': return (
      <View style={{ gap: space.s }}>{b.items.map((it, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: space.s }}><Text style={{ fontSize: type.body, color: c.text2, minWidth: 18 }}>{b.ordered ? `${i + 1}.` : '•'}</Text><View style={{ flex: 1 }}><Runs runs={it} /></View></View>
      ))}</View>
    );
    case 'img': return <Photo uri={b.src} alt={b.alt} />;
    case 'table': return (
      <View style={{ gap: space.s }}>{b.rows.map((row, i) => (
        <Row key={i} title={row[0] ?? ''} detail={row.slice(1).map((v, j) => (b.head[j + 1] ? `${b.head[j + 1]}: ${v}` : v)).join('\n')} />
      ))}</View>
    );
    case 'cta': return <Button title={b.label} onPress={() => go(b.href)} />;
  }
}

/** Any public page of the site, drawn with native components from the page's own content (REQ-094). */
export function Page({ path }: { path: string }) {
  const go = useGo();
  const [doc, setDoc] = useState<ScreenDoc | null>(seen.get(path) ?? null);
  const [err, setErr] = useState<{ code: string; text: string } | null>(null);
  const load = useCallback(async () => {
    const r = await api.screen(path);
    if (r.ok) { seen.set(path, r.data); setDoc(r.data); setErr(null); } else setErr({ code: r.code, text: r.error });
  }, [path]);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  if (!doc && !err) return <Screen><Skeleton rows={5} /></Screen>;
  if (!doc) return (
    <Screen>
      <Empty title={err!.code === 'not_found' ? 'Page not found' : 'This page did not load'} body={err!.code === 'offline' ? 'Check your signal and try again.' : err!.text} />
      <Button title="Try again" onPress={load} />
      <Button kind="quiet" title="Back to the shop" onPress={() => go('/')} />
    </Screen>
  );
  return (
    <Screen>
      {err ? <Note kind="warn">Showing the last copy. {err.text}</Note> : null}
      <View style={{ gap: space.l }}>{doc.blocks.map((b, i) => <BlockView key={i} b={b} />)}</View>
    </Screen>
  );
}
