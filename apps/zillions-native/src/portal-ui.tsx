// Small pieces the portal screens share, built only from the kit's components (no new button, row or card style).
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Image, Text, View } from 'react-native';
import { fit } from '@almash/kit/select/match';
import { PullActionsList } from '@almash/kit/native-app/PullActions';
import type { Answer } from './api';
import type { FileRef } from './portal-api';
import { imageSource } from './portal-session';
import { Button, Card, Chips, Empty, Enter, Field, H1, Note, P, Row, Screen, Sheet, Skeleton, success, Switch, useLatest, useTheme, Said } from './ui';
import { font, space, type } from './theme';
import { useFrame } from './frame';
import { inRows } from './frame-size';
import { stay } from './stay';
import { useBack } from './net-session';
import { useBackOne, useOnShow } from './nav';
import { same } from './same';

export { longDay } from './dates';
export const longMonth = (iso: string) => new Date(`${iso.slice(0, 7)}-15T12:00:00Z`).toLocaleDateString('en-CA', { month: 'long', year: 'numeric', timeZone: 'UTC' });
export const num = (n: number) => n.toLocaleString('en-CA');

/** Load once, again on pull or focus; the last answer stays while a fresh one loads. */
export function useLoad<T>(fn: () => Promise<Answer<T>>) {
  const [data, setData] = useState<T | null>(null); const [err, setErr] = useState<{ code: string; text: string } | null>(null); const [copy, setCopy] = useState(false);
  const load = useCallback(async () => { const r = await fn(); if (r.ok) { setCopy(!!r.savedAt); setData((was) => same(was, r.data)); setErr(null); } else setErr({ code: r.code, text: r.error }); }, [fn]);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  useBack(load); useOnShow(load);
  return { data, err, load, setData, /** this is the copy on the phone: some of it is left out */ copy };
}

/** A scrolling screen that refreshes on pull. */
export const Pull = ({ onRefresh, wide, children }: { onRefresh: () => Promise<unknown> | void; wide?: boolean; children: ReactNode }) => <Screen wide={wide} onRefresh={onRefresh}>{children}</Screen>;

/** The loading, offline and error states of a screen; draws `children` once the data is here. */
export function Loaded({ ready, err, load, children }: { ready: boolean; err: { code: string; text: string } | null; load: () => void; children: ReactNode }) {
  const back = useBackOne();
  if (ready) return <>{children}</>;
  if (!err) return <Screen><Skeleton rows={5} /></Screen>;
  return <Screen><Empty title={err.code === 'offline' ? 'You are offline' : err.code === 'not_found' ? 'Not found' : 'This did not load'} body={err.text} />{err.code === 'not_found' ? <Button title="Go back" onPress={back} /> : <Button title="Try again" onPress={load} />}</Screen>;
}

/** Run a write: the answer shows as a note, the button shows it is working. */
export function useAct() {
  const [msg, setMsg] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null); const [busy, setBusy] = useState(false);
  const run = useCallback(async <T,>(p: () => Promise<Answer<T>>, okText?: (d: T) => string): Promise<Answer<T>> => {
    setBusy(true); setMsg(null);
    const r = await p();
    setBusy(false);
    if (r.ok) { setMsg({ kind: 'ok', text: okText ? okText(r.data) : ((r.data as { message?: string })?.message ?? 'Saved.') }); success(); } else setMsg({ kind: 'bad', text: r.error });
    return r;
  }, []);
  return { msg, setMsg, busy, run };
}
export const Msg = ({ m }: { m: { kind: 'ok' | 'bad'; text: string } | null }) => (m ? <Said ok={m.kind === 'ok'}>{m.text}</Said> : null);

/** A picture the server sends as bytes: the phone adds the token. */
export function AuthImage({ file, alt, ratio = 4 / 3 }: { file: FileRef; alt: string; ratio?: number }) {
  const { c } = useTheme();
  const [src, setSrc] = useState<{ uri: string; headers: Record<string, string> } | null>(null);
  const [bad, setBad] = useState(false);
  useEffect(() => { setBad(false); imageSource(file).then(setSrc); }, [file.path, file.as]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (bad) return <Note kind="warn">The picture did not load. Check your signal, then pull down to try again.</Note>;
  return <View style={{ aspectRatio: ratio, backgroundColor: c.surface, overflow: 'hidden' }}>{src ? <Image source={src} onError={() => setBad(true)} accessibilityLabel={alt} style={{ flex: 1 }} resizeMode="contain" /> : null}</View>;
}

/** A yes or no. */
export function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m, minHeight: 44 }}>
      <Text onPress={() => onChange(!value)} suppressHighlighting importantForAccessibility="no" style={{ flex: 1, fontSize: type.body, fontFamily: font.body, color: c.text, paddingVertical: space.s }}>{label}</Text>
      <Switch value={value} onValueChange={onChange} accessibilityLabel={label} />
    </View>
  );
}

/** One choice from a list, in a bottom sheet. More than five can be searched. */
export function Pick({ label, value, options, onChange }: { label: string; value: string; options: Array<[string, string]>; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false); const [q, setQ] = useState('');
  const close = () => { setOpen(false); setQ(''); };
  return (
    <>
      <Row title={label} detail={options.find(([v]) => v === value)?.[1] ?? 'Choose'} trailing="Change" onPress={() => setOpen(true)} />
      <Sheet open={open} onClose={close} title={label}>
        {options.length > 5 ? <Field label="Search" value={q} onChangeText={setQ} autoCorrect={false} returnKeyType="search" /> : null}
        {fit(options, q, ([, t]) => t).map(([v, t]) => <Row key={v} title={t} trailing={v === value ? 'Chosen' : undefined} onPress={() => { onChange(v); close(); }} />)}
      </Sheet>
    </>
  );
}

/** A list with the pull actions: pull a little for search, further for the filters. */
export function PullList<T>({ title, rows, load, render, rowKey, match, filters, empty, header, footer, offline }: {
  title: string; rows: T[] | null; load: () => Promise<unknown>; render: (r: T, i: number) => ReactNode; rowKey: (r: T) => string; match: (r: T, q: string) => boolean;
  filters?: Array<{ id: string; label: string; keep: (r: T) => boolean }>; empty: { title: string; body: string }; header?: ReactNode; footer?: ReactNode; offline?: string | null;
}) {
  const [q, setQ] = useState(''); const [find, setFind] = useState(false); const [f, setF] = useState<string>('');
  const { pair, wide } = useFrame(); const n = pair ? 2 : 1;
  const keep = filters?.find((x) => x.id === f)?.keep;
  const pick = (id: string) => setF((cur) => (cur === id ? '' : id));
  const many = (rows ?? []).length > 5;
  const refresh = useLatest(load); const search = useLatest(() => setFind(true));
  const shown = (rows ?? []).filter((r) => (!keep || keep(r)) && (!q.trim() || match(r, q.trim().toLowerCase())));
  return (
    <PullActionsList
      renderScrollComponent={stay} data={inRows(shown, n)} keyExtractor={(r) => rowKey(r[0]!)} contentContainerStyle={{ padding: space.l, paddingBottom: space.xxl, gap: space.m, width: '100%', maxWidth: wide, alignSelf: 'center' }} onRefresh={refresh} hasSearch onSearch={search}
      keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets
      actions={filters?.map((x) => ({ id: x.id, label: x.label }))} onAction={pick}
      header={<View style={{ gap: space.m }}><H1>{title}</H1>{offline ? <Note kind="bad">{offline}</Note> : null}{header}
        {find || many ? <Field label="Search" value={q} onChangeText={setQ} returnKeyType="search" autoCorrect={false} /> : null}
        {filters && many ? <Chips label="Show" options={[{ value: '', label: 'All' }, ...filters.map((x) => ({ value: x.id, label: x.label }))]} value={f} onChange={setF} /> : null}</View>}
      ListFooterComponent={footer && rows ? <View style={{ gap: space.m, marginTop: space.l }}>{footer}</View> : undefined}
      ListEmptyComponent={rows === null ? (offline ? <Button title="Try again" onPress={load} /> : <Skeleton rows={4} />) : <Empty title={q || f ? 'Nothing matches' : empty.title} body={q || f ? 'Clear the search or the filter.' : empty.body} />}
      renderItem={({ item, index }) => <Enter index={index}><View style={{ flexDirection: 'row', gap: space.m }}>{Array.from({ length: n }, (_, k) => <View key={k} style={{ flex: 1 }}>{item[k] ? render(item[k], index * n + k) : null}</View>)}</View></Enter>} />
  );
}
export { Card };
