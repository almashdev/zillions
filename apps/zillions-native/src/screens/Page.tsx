import { useCallback, useEffect, useState } from 'react';
import { Image, Text, useWindowDimensions, View } from 'react-native';
import { useLayout } from '@almash/kit/native-app/Layout';
import logo from '../../assets/logo-white.png';
import type { Block, Run, ScreenDoc } from '../api';
import { api } from '../session';
import { useBack } from '../net-session';
import { useGo } from '../nav';
import { brand, font, space, type } from '../theme';
import { Button, Empty, H1, H2, Kicker, Note, P, Photo, Row, Screen, Skeleton, useTheme } from '../ui';

const seen = new Map<string, ScreenDoc>();   // the last copy of each page this run, shown while a fresh one loads or the phone is offline

function Runs({ runs }: { runs: Run[] }) {
  const { c } = useTheme(); const go = useGo();
  return <Text style={{ fontFamily: font.body, fontSize: type.body, lineHeight: 25, color: c.text }}>{runs.map((r, i) => (
    <Text key={i} accessibilityRole={r.href ? 'link' : undefined} onPress={r.href ? () => go(r.href!) : undefined}
      style={{ fontFamily: r.bold ? font.bodyBold : font.body, ...(r.href ? { color: c.accentInk, textDecorationLine: 'underline' as const } : {}) }}>{r.text}</Text>
  ))}</Text>;
}

export function BlockView({ b }: { b: Block }) {
  const { c } = useTheme(); const go = useGo();
  switch (b.t) {
    case 'h': return b.level === 1 ? <H1>{b.text}</H1> : <H2>{b.text}</H2>;
    case 'p': return <Runs runs={b.runs} />;
    case 'list': return (
      <View style={{ gap: space.s }}>{b.items.map((it, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: space.s }}><Text style={{ fontSize: type.body, lineHeight: 25, fontFamily: font.body, color: c.text2, minWidth: 18 }}>{b.ordered ? `${i + 1}.` : '•'}</Text><View style={{ flex: 1 }}><Runs runs={it} /></View></View>
      ))}</View>
    );
    case 'img': return <Photo uri={b.src} alt={b.alt} />;
    case 'table': return (
      <View style={{ gap: space.s }}>{b.rows.map((row, i) => (
        <Row key={i} title={row[0] ?? ''} detail={row.slice(1).map((v, j) => (b.head[j + 1] ? `${b.head[j + 1]}: ${v}` : v)).join('\n')} />
      ))}</View>
    );
    case 'kick': return <Kicker>{b.text}</Kicker>;
    case 'link': return <Row title={b.title} detail={b.detail} onPress={() => go(b.href)} />;
    case 'cta': return <Button title={b.label} onPress={() => go(b.href)} />;
  }
}

const short = (b: Block) => b.t === 'p' && b.runs.length === 1 && !b.runs[0]!.href && b.runs[0]!.text.length <= 24;
/** Blocks that belong side by side come together: links in two columns on a tablet, a run of short facts in one box. */
function Blocks({ blocks }: { blocks: Block[] }) {
  const { c } = useTheme(); const { cls } = useLayout();
  const out: Array<{ kind: 'one' | 'links' | 'facts'; items: Block[] }> = [];
  for (const b of blocks) {
    const kind = b.t === 'link' ? 'links' : short(b) ? 'facts' : 'one';
    const last = out[out.length - 1];
    if (kind !== 'one' && last?.kind === kind) last.items.push(b); else out.push({ kind, items: [b] });
  }
  return (
    <View style={{ gap: space.m }}>
      {out.map((g, i) => g.kind === 'links' ? (
        <View key={i} style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xl }}>{g.items.map((b, j) => <View key={j} style={{ flexBasis: cls === 'compact' ? '100%' : '45%', flexGrow: 1 }}><BlockView b={b} /></View>)}</View>
      ) : g.kind === 'facts' && g.items.length > 3 ? (
        <View key={i} style={{ flexDirection: 'row', flexWrap: 'wrap', backgroundColor: c.surface, padding: space.m, rowGap: space.m }}>{g.items.map((b, j) => <Text key={j} style={{ width: '50%', paddingHorizontal: space.xs, textAlign: 'center', fontFamily: font.sub, fontSize: 15, letterSpacing: 0.6, textTransform: 'uppercase', color: c.text }}>{b.t === 'p' ? b.runs[0]!.text : ''}</Text>)}</View>
      ) : g.items.map((b, j) => <BlockView key={`${i}.${j}`} b={b} />))}
    </View>
  );
}

/** The top of the home page: black with the logo, the line and the two buttons, as on the site. */
function Hero({ blocks }: { blocks: Block[] }) {
  const go = useGo(); const { width } = useWindowDimensions(); const { max } = useLayout();
  const out = -space.l - Math.max(0, (width - (max ?? width)) / 2);   // edge to edge, also on a tablet
  return (
    <View style={{ backgroundColor: brand.black, borderTopWidth: 4, borderTopColor: brand.red, marginHorizontal: out, marginTop: -space.l, paddingHorizontal: space.l, paddingVertical: space.xxl, gap: space.l, alignItems: 'center' }}>
      {blocks.map((b, i) => (b.t === 'kick' ? (
        <View key={i} style={{ alignItems: 'center', gap: space.l }}><Kicker dark>{b.text}</Kicker><Image source={logo} accessibilityLabel="Zillions" style={{ width: 260, height: 72 }} resizeMode="contain" /></View>
      ) : b.t === 'p' ? <Text key={i} style={{ color: 'rgba(255,255,255,0.8)', fontFamily: font.sub, fontSize: 19, lineHeight: 27, textAlign: 'center', maxWidth: 560 }}>{b.runs.map((r) => r.text).join('')}</Text>
        : b.t === 'cta' || b.t === 'link' ? <View key={i} style={{ width: '100%', maxWidth: 360 }}><Button kind={b.t === 'cta' ? 'primary' : 'quiet'} tone="dark" title={b.t === 'cta' ? b.label : b.title} onPress={() => go(b.href)} /></View> : null))}
    </View>
  );
}

/** Any public page of the site, drawn with native components from the page's own content (REQ-094). */
export function Page({ path }: { path: string }) {
  const go = useGo();
  const clean = path.split('?')[0]!;
  const [doc, setDoc] = useState<ScreenDoc | null>(seen.get(clean) ?? null);
  const [err, setErr] = useState<{ code: string; text: string } | null>(null);
  const load = useCallback(async () => {
    const r = await api.screen(clean);
    if (r.ok) { seen.set(clean, r.data); setDoc(r.data); setErr(null); } else setErr({ code: r.code, text: r.error });
  }, [clean]);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  useBack(load);
  if (!doc && !err) return <Screen><Skeleton rows={5} /></Screen>;
  if (!doc) return (
    <Screen onRefresh={load}>
      <Empty title={err!.code === 'not_found' ? 'Page not found' : 'This page did not load'} body={err!.text} />
      {err!.code === 'not_found' ? null : <Button title="Try again" onPress={load} />}
      <Button kind="quiet" title="Browse the catalogue" onPress={() => go('/catalog')} />
    </Screen>
  );
  const cut = clean === '/' ? doc.blocks.findIndex((b) => b.t === 'cta') : -1;
  const top = cut < 0 ? 0 : doc.blocks[cut + 1]?.t === 'link' ? cut + 2 : cut + 1;
  return (
    <Screen onRefresh={load}>
      {top ? <Hero blocks={doc.blocks.slice(0, top)} /> : null}
      {err && err.code !== 'offline' ? <Note kind="warn">Showing the last copy. {err.text}</Note> : null}
      <Blocks blocks={doc.blocks.slice(top)} />
    </Screen>
  );
}
