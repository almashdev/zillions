import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View, type LayoutChangeEvent } from 'react-native';
import type { ScreenDoc } from '../api';
import type { Art, Block, Run } from '../blocks';
import { Garment, GROUND } from '../design/Garment';
import type { GarmentSide } from '../design/garments';
import { Bar } from '../shop-ui';
import { Tool } from '../tools';
import { api } from '../session';
import { useBack } from '../net-session';
import { useGo } from '../nav';
import { useFrame } from '../frame';
import { heroSize } from '../frame-size';
import { brand, font, HIT, space, type } from '../theme';
import { Button, Card, Empty, H1, H2, Kicker, Note, Photo, Pressy, Row, Screen, Skeleton, useTheme } from '../ui';

const seen = new Map<string, ScreenDoc>();   // the last copy of each page this run, shown while a fresh one loads or the phone is offline

function Runs({ runs }: { runs: Run[] }) {
  const { c } = useTheme(); const go = useGo();
  return <Text style={{ fontFamily: font.body, fontSize: type.body, lineHeight: 25, color: c.text }}>{runs.map((r, i) => (
    <Text key={i} accessibilityRole={r.href ? 'link' : undefined} onPress={r.href ? () => go(r.href!) : undefined}
      style={{ fontFamily: r.bold ? font.bodyBold : font.body, ...(r.href ? { color: c.accentInk, textDecorationLine: 'underline' as const } : {}) }}>{r.text}</Text>
  ))}</Text>;
}
const Drawing = ({ a, size, label }: { a: Art; size: number; label?: string }) => <View style={{ width: size, height: size, backgroundColor: GROUND }}><Garment type={a.type} hex={a.hex} side={a.side as GarmentSide} box={a.place} solid label={label} /></View>;

/** A table: columns where each has room for its words, else one box a row with the name of every value. */
export function Table({ b }: { b: Extract<Block, { t: 'table' }> }) {
  const { c } = useTheme(); const go = useGo(); const { room, max, grow } = useFrame(); const [w, setW] = useState(Math.min(room, max) - space.l * 2);   // the room it really has: it may sit in a card or in half a page
  const measure = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);
  const n = Math.max(b.head.length, ...b.rows.map((r) => r.length)), longest = (xs: string[], cut: RegExp) => Math.max(1, ...xs.flatMap((x) => x.split(cut)).map((x) => x.length));
  // what each column needs: its longest word whole, and up to 16 letters of a value on one line
  const need = Array.from({ length: n }, (_, j) => { const cells = b.rows.map((r) => r[j] ?? ''); return 14 + Math.max(7.5 * longest([b.head[j] ?? ''], /\s/), 9.3 * Math.max(longest(cells, /\s/), Math.min(16, longest(cells, /\n/)))); });
  const fits = w >= grow * need.reduce((a, x) => a + x, 0);
  // one box a row: what the row is, then each value beside its name, or under it when it is a sentence
  if (!fits) return (
    <View onLayout={measure}>{b.rows.map((row, i) => { const to = b.to?.[i], at = Math.max(0, row.findIndex(Boolean)), one = (row[at] ?? '').replaceAll('\n', ', '), title = /^[\d,]+$/.test(one) && b.head[at] ? `${b.head[at]}: ${one}` : one;
      const pairs = row.map((v, j) => ({ name: (b.head[j] ?? '').replaceAll('\n', ' '), v: v.replaceAll('\n', ', '), best: b.best?.[i] === j })).filter((x, j) => j > at && x.v);
      const box = (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.m, borderBottomWidth: 1, borderBottomColor: c.line }}>
          <View style={{ flex: 1, gap: space.xs }}>
            {title ? <Text style={{ color: c.text, fontFamily: font.bodyBold, fontSize: type.body, lineHeight: 23 }}>{title}</Text> : null}
            {pairs.map((x, j) => { const beside = x.name.length + x.v.length <= 34 / grow; return (
              <View key={j} style={{ flexDirection: beside ? 'row' : 'column', justifyContent: 'space-between', columnGap: space.m }}>
                {x.name ? <Text style={{ flexShrink: 1, color: c.text2, fontFamily: font.body, fontSize: type.small, lineHeight: 21 }}>{x.name}{x.best ? ', lowest' : ''}</Text> : null}
                <Text style={{ color: c.text, fontFamily: x.best ? font.bodyBold : font.body, fontSize: 15, lineHeight: 21 }}>{x.v}</Text>
              </View>
            ); })}
          </View>
          {to ? <Text accessible={false} style={{ color: c.accent, fontSize: 20 }}>›</Text> : null}
        </View>
      );
      return to ? <Pressy key={i} role="link" label={[title, ...pairs.map((x) => `${x.name} ${x.v}`)].join(', ')} onPress={() => go(to)}>{box}</Pressy> : <View key={i}>{box}</View>;
    })}</View>
  );
  const line = (cells: string[], head: boolean, best = -1) => cells.map((v, j) => <Text key={j} style={{ flexGrow: 1, flexShrink: 1, flexBasis: need[j]! * grow, paddingHorizontal: 6, paddingVertical: space.m, color: c.text, fontSize: head ? type.small : 15, lineHeight: 20, fontFamily: head ? font.sub : j === 0 || j === best ? font.bodyBold : font.body }}>{v}</Text>);
  return (
    <View onLayout={measure} style={{ borderWidth: 1, borderColor: c.line }}>
      {b.head.some(Boolean) ? <View style={{ flexDirection: 'row', backgroundColor: c.surface }}>{line(Array.from({ length: n }, (_, j) => b.head[j] ?? ''), true)}</View> : null}
      {b.rows.map((row, i) => { const to = b.to?.[i], cells = <View style={{ flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: c.line, minHeight: HIT }}>{line(Array.from({ length: n }, (_, j) => row[j] ?? ''), false, b.best?.[i])}{to ? <Text accessible={false} style={{ color: c.accent, fontSize: 20, paddingRight: space.s }}>›</Text> : null}</View>;
        return to ? <Pressy key={i} role="link" label={row.join(', ')} onPress={() => go(to)}>{cells}</Pressy> : <View key={i}>{cells}</View>; })}
    </View>
  );
}
function Fold({ b, address }: { b: Extract<Block, { t: 'fold' }>; address: string }) {
  const { c } = useTheme(); const [open, setOpen] = useState(!!b.open);
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: c.line }}>
      <Pressable accessibilityRole="button" accessibilityLabel={b.title} accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ minHeight: HIT, flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.m }}>
        <Text style={{ flex: 1, color: c.text, fontFamily: font.bodyBold, fontSize: type.body, lineHeight: 23 }}>{b.title}</Text><Text accessible={false} style={{ color: c.accent, fontSize: 24, lineHeight: 26 }}>{open ? '\u2212' : '+'}</Text>
      </Pressable>
      {open ? <View style={{ paddingBottom: space.l }}><Blocks blocks={b.blocks} address={address} /></View> : null}
    </View>
  );
}
function Linked({ b }: { b: Extract<Block, { t: 'link' }> }) {
  const { c } = useTheme(); const go = useGo();
  if (!b.art) return <Row title={b.title} detail={b.detail} onPress={() => go(b.href)} />;
  return (
    <Pressy role="link" label={[b.title, b.detail].filter(Boolean).join(', ')} onPress={() => go(b.href)}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.m, borderBottomWidth: 1, borderBottomColor: c.line }}>
        <Drawing a={b.art} size={76} />
        <View style={{ flex: 1, gap: 2 }}><Text style={{ color: c.text, fontFamily: font.bodyBold, fontSize: type.body }}>{b.title}</Text>{b.detail ? <Text style={{ color: c.text2, fontFamily: font.body, fontSize: type.small, lineHeight: 20 }}>{b.detail}</Text> : null}</View>
        <Text accessible={false} style={{ color: c.accent, fontSize: 20 }}>›</Text>
      </View>
    </Pressy>
  );
}

function BlockView({ b, address }: { b: Block; address: string }) {
  const { c } = useTheme(); const go = useGo(); const { room, max, grow } = useFrame();
  switch (b.t) {
    case 'h': return b.level === 1 ? <H1>{b.text}</H1> : b.level === 2 ? <H2>{b.text}</H2> : <Text accessibilityRole="header" style={{ color: c.text, fontFamily: font.sub, fontSize: 20, lineHeight: 26, marginTop: space.xs }}>{b.text}</Text>;
    case 'p': return <Runs runs={b.runs} />;
    case 'list': return (
      <View style={{ gap: space.s }}>{b.items.map((it, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: space.s }}><Text style={{ fontSize: type.body, lineHeight: 25, fontFamily: font.body, color: c.text2, minWidth: 18 }}>{b.ordered ? `${i + 1}.` : '\u2022'}</Text><View style={{ flex: 1 }}><Runs runs={it} /></View></View>
      ))}</View>
    );
    case 'img': return <Photo uri={b.src} alt={b.alt} />;
    case 'art': { const n = Math.min(b.items.length, 4), across = n === 4 ? 2 : n, one = Math.min(n === 1 ? 260 : 150, (Math.min(room, max) - space.l * 4 - 2 - space.s * (across - 1)) / across); return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s, justifyContent: 'center' }}>{b.items.map((a, i) => <Drawing key={i} a={a} size={one} label={b.alt || undefined} />)}</View>; }
    case 'table': return <Table b={b} />;
    case 'kick': return <Kicker>{b.text}</Kicker>;
    case 'link': return <Linked b={b} />;
    case 'cta': return <Button title={b.label} onPress={() => go(b.href)} />;
    case 'facts': return (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', backgroundColor: c.surface, padding: space.m, rowGap: space.m }}>{b.items.map((f, i) => (
        <View key={i} accessible accessibilityLabel={`${f.label}: ${f.value}`} style={{ width: factWidth(b.items.map((x) => x.value), 9.5, { room, max, grow }), paddingHorizontal: space.xs, gap: 2 }}><Text style={{ color: c.text, fontFamily: font.sub, fontSize: 20, lineHeight: 25 }}>{f.value}</Text><Text style={{ color: c.text2, fontFamily: font.body, fontSize: type.small, lineHeight: 18 }}>{f.label}</Text></View>
      ))}</View>
    );
    case 'bars': return (
      <View style={{ gap: space.m }}><H2>{b.title}</H2>{b.rows.map((r, i) => (
        <View key={i} accessible accessibilityLabel={`${r.label}: ${r.text}`} style={{ gap: 6 }}><View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}><Text style={{ flex: 1, color: c.text, fontFamily: font.body, fontSize: type.body }}>{r.label}</Text><Text style={{ color: c.text, fontFamily: font.bodyBold, fontSize: type.body }}>{r.text}</Text></View><Bar still pct={r.pct} /></View>
      ))}</View>
    );
    case 'fold': return <Fold b={b} address={address} />;
    case 'card': return <Card><Blocks blocks={b.blocks} address={address} /></Card>;
    case 'tool': return <Tool name={b.name} with={b.with} address={address} />;
  }
}

/** Facts stand two in a row, or one when the longest word has no room in half the box. `letter` is the width of one. */
const factWidth = (words: string[], letter: number, f: { room: number; max: number; grow: number }) => (Math.max(1, ...words.flatMap((w) => w.split(/\s/)).map((w) => w.length)) * letter * f.grow > (Math.min(f.room, f.max) - space.l * 2 - space.m * 2) / 2 - space.s ? '100%' as const : '50%' as const);
const short = (b: Block) => b.t === 'p' && b.runs.length === 1 && !b.runs[0]!.href && b.runs[0]!.text.length <= 24;
/** Blocks that belong side by side come together: links in two columns on a tablet, a run of short facts in one box. */
export function Blocks({ blocks, address = '' }: { blocks: Block[]; address?: string }) {
  const { c } = useTheme(); const { room, max, grow } = useFrame();
  const out: Array<{ kind: 'one' | 'links' | 'facts'; items: Block[] }> = [];
  for (const b of blocks) {
    const kind = b.t === 'link' ? 'links' : short(b) ? 'facts' : 'one';
    const last = out[out.length - 1];
    if (kind !== 'one' && last?.kind === kind) last.items.push(b); else out.push({ kind, items: [b] });
  }
  return (
    <View style={{ gap: space.m }}>
      {out.map((g, i) => g.kind === 'links' ? (
        <View key={i} style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xl }}>{g.items.map((b, j) => <View key={j} style={{ flexBasis: room < 600 || max / grow < 500 ? '100%' : '45%', flexGrow: 1 }}><BlockView b={b} address={address} /></View>)}</View>
      ) : g.kind === 'facts' && g.items.length > 3 ? (
        <View key={i} style={{ flexDirection: 'row', flexWrap: 'wrap', backgroundColor: c.surface, padding: space.m, rowGap: space.m }}>{g.items.map((b, j) => <Text key={j} style={{ width: factWidth(g.items.map((x) => (x.t === 'p' ? x.runs[0]!.text : '')), 8.6, { room, max, grow }), paddingHorizontal: space.xs, textAlign: 'center', fontFamily: font.sub, fontSize: type.label, letterSpacing: 0.6, textTransform: 'uppercase', color: c.text }}>{b.t === 'p' ? b.runs[0]!.text : ''}</Text>)}</View>
      ) : g.items.map((b, j) => <BlockView key={`${i}.${j}`} b={b} address={address} />))}
    </View>
  );
}

/** The top of the home page: black with the opening words, as on the site; the live price follows it. */
function Hero({ blocks }: { blocks: Block[] }) {
  const { room, max, left, right } = useFrame();
  const side = Math.max(0, (room - max) / 2) + space.l;   // edge to edge, also on a tablet and beside a strip the phone keeps free
  return (
    <View style={{ backgroundColor: brand.black, borderTopWidth: 4, borderTopColor: brand.red, marginLeft: -side - left, marginRight: -side - right, marginTop: -space.l, paddingLeft: left + space.l, paddingRight: right + space.l, paddingVertical: space.xl, gap: space.m, alignItems: 'center' }}>
      {blocks.map((b, i) => {
        if (b.t === 'kick') return <Kicker key={i} dark>{b.text}</Kicker>;
        if (b.t === 'p') return <Text key={i} style={{ color: brand.whiteSoft, fontFamily: font.sub, fontSize: 20, lineHeight: 28, textAlign: 'center', maxWidth: 440 }}>{b.runs.map((r) => r.text).join('')}</Text>;
        if (b.t !== 'h') return null;
        const lines = b.text.split(/(?<=\.)\s+/), size = heroSize(lines, room - 2 * space.l);   // a sentence a line, as on the site
        return <Text key={i} accessibilityRole="header" maxFontSizeMultiplier={1.4} style={{ color: brand.white, fontFamily: font.display, fontSize: size, lineHeight: Math.round(size * 1.12), letterSpacing: 1, textAlign: 'center', textTransform: 'uppercase' }}>{lines.join('\n')}</Text>;
      })}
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
  const top = clean === '/' ? Math.max(0, doc.blocks.findIndex((b) => b.t === 'tool')) : 0;
  return (
    <Screen onRefresh={load} bleed={top > 0}>
      {top ? <Hero blocks={doc.blocks.slice(0, top)} /> : null}
      {err && err.code !== 'offline' ? <Note kind="warn">Showing the last copy. {err.text}</Note> : null}
      <Blocks blocks={doc.blocks.slice(top)} address={path} />
    </Screen>
  );
}
