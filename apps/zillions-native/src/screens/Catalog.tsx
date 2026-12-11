import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { PullActionsList } from '@almash/kit/native-app/PullActions';
import type { Catalog as C, ProductCard } from '../shop-api';
import { cad, shop, siteFile, useCartItems } from '../shop-session';
import { useGo } from '../nav';
import { Badge, Button, Card, Empty, Enter, Field, H1, Note, P, Pressy, Sheet, Skeleton, useTheme } from '../ui';
import { Choices } from '../shop-ui';
import { radius, space, type } from '../theme';

const METHOD_SHORT: Record<string, string> = { screen_print: 'SP', embroidery: 'EMB', dtf: 'DTF', dtg: 'DTG' };
const ACTIONS = [{ id: 'search', label: 'Search' }, { id: 'filter', label: 'Filter' }, { id: 'cart', label: 'Cart' }];

function Tile({ p, i }: { p: ProductCard; i: number }) {
  const { c } = useTheme(); const go = useGo();
  return (
    <View style={{ flex: 1, padding: space.xs }}>
      <Enter index={i}>
        <Pressy onPress={() => go(`/product/${p.slug}`)} label={`${p.name}, from ${cad(p.base_price_cents)}`}>
          <View style={{ backgroundColor: c.card, borderColor: c.line, borderWidth: 1, borderRadius: radius.outer, overflow: 'hidden' }}>
            <View style={{ aspectRatio: 1, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
              {p.image ? <Image source={{ uri: p.image }} accessibilityLabel={p.name} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : <Text style={{ color: c.text2 }}>{p.product_type.replace('-', ' ')}</Text>}
              {p.colors.length > 1 ? (
                <View style={{ position: 'absolute', left: space.s, bottom: space.s, flexDirection: 'row', gap: 4 }}>
                  {p.colors.slice(0, 5).map((s) => <View key={s.color} accessibilityLabel={s.color} style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: s.hex, borderWidth: 1, borderColor: c.line }} />)}
                  {p.colors.length > 5 ? <Text style={{ color: c.text, fontSize: 11 }}>+{p.colors.length - 5}</Text> : null}
                </View>
              ) : null}
            </View>
            <View style={{ padding: space.m, gap: space.xs }}>
              <Text style={{ color: c.text2, fontSize: 11, textTransform: 'uppercase' }}>{p.brand}</Text>
              <Text numberOfLines={2} style={{ color: c.text, fontSize: type.body, fontWeight: '700' }}>{p.name}</Text>
              <Text style={{ color: c.text2, fontSize: type.small }}>from <Text style={{ color: c.text, fontWeight: '700' }}>{cad(p.base_price_cents)}</Text></Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>{p.methods.map((m) => <Badge key={m} kind="ok">{METHOD_SHORT[m] ?? m.toUpperCase()}</Badge>)}</View>
            </View>
          </View>
        </Pressy>
      </Enter>
    </View>
  );
}

// The site's /catalog: category and decoration filters, search, 24 a page. Pull down to search, filter or open the cart.
export function Catalog({ q_type, q_method, q_q }: { q_type?: string; q_method?: string; q_q?: string }) {
  const go = useGo(); const items = useCartItems();
  const [type, setType] = useState(q_type ?? ''); const [method, setMethod] = useState(q_method ?? ''); const [q, setQ] = useState(q_q ?? '');
  const [rows, setRows] = useState<ProductCard[]>([]); const [meta, setMeta] = useState<C | null>(null);
  const [page, setPage] = useState(1); const [state, setState] = useState<'load' | 'more' | 'done' | 'error'>('load'); const [err, setErr] = useState<{ text: string; code: string } | null>(null);
  const [filter, setFilter] = useState(false); const [search, setSearch] = useState(!!q_q); const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [applied, setApplied] = useState(q_q ?? '');

  const load = useCallback(async (p: number, reset: boolean) => {
    setState(p > 1 ? 'more' : 'load');
    const r = await shop.catalog({ type, method, q: applied, page: p });
    if (!r.ok) { setErr({ text: r.error, code: r.code }); setState('error'); return; }
    setErr(null); setMeta(r.data); setPage(p); setRows((x) => (reset ? r.data.rows : [...x, ...r.data.rows])); setState('done');
  }, [type, method, applied]);
  useEffect(() => { Promise.resolve().then(() => load(1, true)); }, [load]);
  useEffect(() => { if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => setApplied(q.trim().slice(0, 60)), 350); return () => { if (timer.current) clearTimeout(timer.current); }; }, [q]);

  const label = meta?.types.find((t) => t.value === type)?.label ?? 'All Products';
  const total = meta?.total ?? 0;
  const more = meta ? page * meta.page_size < total : false;
  const header = (
    <View style={{ padding: space.l, gap: space.m }}>
      <P quiet>Catalog</P>
      <H1>{label}</H1>
      {meta ? <P quiet>{total} product{total !== 1 ? 's' : ''}</P> : null}
      {meta ? <Choices label="Category" options={meta.types} value={type} onChange={setType} /> : null}
      {meta ? <Choices label="Decoration" options={meta.methods} value={method} onChange={setMethod} /> : null}
      {search || q ? <Field label="Search" value={q} onChangeText={setQ} maxLength={60} returnKeyType="search" autoCorrect={false} /> : <Button kind="quiet" title="Search the catalog" onPress={() => setSearch(true)} />}
      {err && rows.length > 0 ? <Note kind="warn">Showing the last copy. {err.text}</Note> : null}
    </View>
  );
  return (
    <View style={{ flex: 1 }}>
      <PullActionsList<ProductCard>
        data={rows} numColumns={2} keyExtractor={(p) => p.id} contentContainerStyle={{ paddingHorizontal: space.s, paddingBottom: space.xxl }}
        header={header} actions={ACTIONS} hasSearch onSearch={() => setSearch(true)}
        onAction={(id) => { if (id === 'search') setSearch(true); else if (id === 'filter') setFilter(true); else go('/cart'); }}
        onRefresh={() => load(1, true)}
        renderItem={({ item, index }) => <Tile p={item} i={index} />}
        onEndReached={() => { if (state === 'done' && more) void load(page + 1, false); }} onEndReachedThreshold={0.5}
        ListEmptyComponent={state === 'load' ? <View style={{ padding: space.l }}><Skeleton rows={6} /></View> : state === 'error' ? (
          <View style={{ padding: space.l, gap: space.m }}><Empty title={err?.code === 'offline' ? 'You are offline' : 'The catalog did not load'} body={err?.code === 'offline' ? 'Check your signal and try again.' : err?.text} /><Button title="Try again" onPress={() => load(1, true)} /></View>
        ) : <View style={{ padding: space.l }}><Empty title="No products found" /></View>}
        ListFooterComponent={state === 'more' ? <View style={{ padding: space.l }}><Skeleton rows={2} /></View> : <View style={{ height: items.length ? 72 : 0 }} />}
      />
      {items.length ? <View style={{ position: 'absolute', left: space.l, right: space.l, bottom: space.l }}><Button title={`View cart (${items.reduce((a, i) => a + i.quantity, 0)} pieces)`} kind="accent" onPress={() => go('/cart')} /></View> : null}
      <Sheet open={filter} onClose={() => setFilter(false)} title="Filter the catalog">
        {meta ? <Choices label="Category" options={meta.types} value={type} onChange={setType} /> : null}
        {meta ? <Choices label="Decoration" options={meta.methods} value={method} onChange={setMethod} /> : null}
        <Card><P quiet>{total} product{total !== 1 ? 's' : ''} match.</P></Card>
      </Sheet>
    </View>
  );
}
