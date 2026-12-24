import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { PullActionsList } from '@almash/kit/native-app/PullActions';
import { useFrame } from '../frame';
import { inRows, tileColumns } from '../frame-size';
import { stay } from '../stay';
import type { Catalog as C, ProductCard } from '../shop-api';
import { cad, shop } from '../shop-session';
import { useBack } from '../net-session';
import { useGo } from '../nav';
import { Badge, Button, Chips, Empty, Enter, Field, H1, Note, P, Pressy, Skeleton, useLatest, useTheme } from '../ui';
import { font, space, type } from '../theme';

const METHOD_SHORT: Record<string, string> = { screen_print: 'SP', embroidery: 'EMB', dtf: 'DTF', dtg: 'DTG' };
const ACTIONS = [{ id: 'cart', label: 'Cart' }, { id: 'quote', label: 'Quote' }, { id: 'clear', label: 'Show all' }];

const WIDEST = 1200;

function Tile({ p, i }: { p: ProductCard; i: number }) {
  const { c } = useTheme(); const go = useGo();
  return (
    <View style={{ flex: 1, padding: space.xs }}>
      <Enter index={i}>
        <Pressy onPress={() => go(`/product/${p.slug}`)} label={`${p.name}, from ${cad(p.base_price_cents)}`}>
          <View style={{ backgroundColor: c.card, borderColor: c.line, borderWidth: 1, overflow: 'hidden' }}>
            <View style={{ aspectRatio: 1, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
              {p.image ? <Image source={{ uri: p.image }} accessibilityLabel={p.name} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : <Text style={{ color: c.text2, fontFamily: font.sub, textTransform: 'capitalize' }}>{p.product_type.replace('-', ' ')}</Text>}
              {p.colors.length > 1 ? (
                <View style={{ position: 'absolute', left: space.s, bottom: space.s, flexDirection: 'row', gap: 4 }}>
                  {p.colors.slice(0, 5).map((s) => <View key={s.color} accessibilityLabel={s.color} style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: s.hex, borderWidth: 1, borderColor: c.line }} />)}
                  {p.colors.length > 5 ? <Text style={{ color: p.image ? '#0A0A0A' : c.text, fontSize: type.tiny, fontFamily: font.sub }}>+{p.colors.length - 5}</Text> : null}
                </View>
              ) : null}
            </View>
            <View style={{ padding: space.m, gap: space.xs }}>
              <Text style={{ color: c.text2, fontSize: type.tiny, fontFamily: font.sub, letterSpacing: 0.8, textTransform: 'uppercase' }}>{p.brand}</Text>
              <Text style={{ color: c.text, fontSize: type.body, fontFamily: font.bodyBold }}>{p.name}</Text>
              <Text style={{ color: c.text2, fontSize: type.small, fontFamily: font.body }}>from <Text style={{ color: c.text, fontFamily: font.bodyBold }}>{cad(p.base_price_cents)}</Text></Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>{p.methods.map((m) => <Badge key={m}>{METHOD_SHORT[m] ?? m.toUpperCase()}</Badge>)}</View>
            </View>
          </View>
        </Pressy>
      </Enter>
    </View>
  );
}

// The site's /catalog: category and decoration filters, search, 24 a page. Pull down to search, filter or open the cart.
export function Catalog({ q_type, q_method, q_q }: { q_type?: string; q_method?: string; q_q?: string }) {
  const go = useGo(); const { room } = useFrame(); const cols = tileColumns(Math.min(room, WIDEST));
  const [type, setType] = useState(q_type ?? ''); const [method, setMethod] = useState(q_method ?? ''); const [q, setQ] = useState(q_q ?? '');
  const [rows, setRows] = useState<ProductCard[]>([]); const [meta, setMeta] = useState<C | null>(null);
  const [page, setPage] = useState(1); const [state, setState] = useState<'load' | 'more' | 'done' | 'error'>('load'); const [err, setErr] = useState<{ text: string; code: string } | null>(null);
  const turn = useRef(0); const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [applied, setApplied] = useState(q_q ?? '');

  const load = useCallback(async (p: number, reset: boolean) => {
    setState(p > 1 ? 'more' : 'load'); const n = ++turn.current;
    const r = await shop.catalog({ type, method, q: applied, page: p });
    if (n !== turn.current) return;   // a slow answer to an older filter
    if (!r.ok) { setErr({ text: r.error, code: r.code }); setState('error'); return; }
    setErr(null); setMeta(r.data); setPage(p); setRows((x) => (reset ? r.data.rows : [...x, ...r.data.rows])); setState('done');
  }, [type, method, applied]);
  useEffect(() => { Promise.resolve().then(() => load(1, true)); }, [load]);
  const again = useLatest(() => load(1, true)); useBack(again);
  useEffect(() => { if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => setApplied(q.trim().slice(0, 60)), 350); return () => { if (timer.current) clearTimeout(timer.current); }; }, [q]);

  const label = meta?.types.find((t) => t.value === type)?.label ?? 'All Products';
  const total = meta?.total ?? 0;
  const more = meta ? page * meta.page_size < total : false;
  const header = (
    <View style={{ padding: space.s, paddingTop: space.l, gap: space.m }}>
      <H1>{label}</H1>
      <Field label="Search" value={q} onChangeText={setQ} maxLength={60} returnKeyType="search" autoCorrect={false} />
      {meta ? <Chips label="Category" options={meta.types} value={type} onChange={setType} /> : null}
      {meta ? <Chips label="Decoration" options={meta.methods} value={method} onChange={setMethod} /> : null}
      {meta ? <P quiet>{total} product{total !== 1 ? 's' : ''}</P> : null}
      {err && err.code !== 'offline' && rows.length > 0 ? <Note kind="warn">Showing the last copy. {err.text}</Note> : null}
    </View>
  );
  return (
    <View style={{ flex: 1 }}>
      <PullActionsList<ProductCard[]>
        data={inRows(rows, cols)} keyExtractor={(r) => r[0]!.id} renderScrollComponent={stay} contentContainerStyle={{ paddingHorizontal: space.s, paddingBottom: space.xxl, width: '100%', maxWidth: WIDEST, alignSelf: 'center' }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        header={header} actions={ACTIONS}
        onAction={(id) => { if (id === 'clear') { setType(''); setMethod(''); setQ(''); } else go(id === 'cart' ? '/cart' : '/quote'); }}
        onRefresh={again}
        renderItem={({ item, index }) => <View style={{ flexDirection: 'row' }}>{Array.from({ length: cols }, (_, k) => (item[k] ? <Tile key={k} p={item[k]} i={index * cols + k} /> : <View key={k} style={{ flex: 1 }} />))}</View>}
        onEndReached={() => { if (state === 'done' && more) void load(page + 1, false); }} onEndReachedThreshold={0.5}
        ListEmptyComponent={state === 'load' ? <View style={{ padding: space.l }}><Skeleton rows={6} /></View> : state === 'error' ? (
          <View style={{ padding: space.l, gap: space.m }}><Empty title={err?.code === 'offline' ? 'You are offline' : 'The catalogue did not load'} body={err?.code === 'offline' ? 'Check your signal and try again.' : err?.text} /><Button title="Try again" onPress={() => load(1, true)} /></View>
        ) : <View style={{ padding: space.l }}><Empty title="No products found" body="Try another word or category." /><Button kind="quiet" title="Show all products" onPress={() => { setType(''); setMethod(''); setQ(''); }} /></View>}
        ListFooterComponent={state === 'more' ? <View style={{ padding: space.l }}><Skeleton rows={2} /></View> : undefined}
      />
    </View>
  );
}
