// Small pieces the portal screens share, built only from the kit's components (no new button, row or card style).
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Image, RefreshControl, ScrollView, Switch, Text, View } from 'react-native';
import { PullActionsList } from '@almash/kit/native-app/PullActions';
import type { Answer } from './api';
import type { FileRef } from './portal-api';
import { imageSource } from './portal-session';
import { Button, Card, Empty, Enter, Field, H1, Note, P, Row, Screen, Sheet, Skeleton, success, useTheme } from './ui';
import { radius, space } from './theme';

export const longDay = (iso: string | null | undefined) => (iso ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T12:00:00` : iso).toLocaleDateString('en-CA', { month: 'long', day: 'numeric', year: 'numeric' }) : '');
export const num = (n: number) => n.toLocaleString('en-CA');

/** Load once, again on pull or focus; the last answer stays while a fresh one loads. */
export function useLoad<T>(fn: () => Promise<Answer<T>>) {
  const [data, setData] = useState<T | null>(null); const [err, setErr] = useState<{ code: string; text: string } | null>(null);
  const load = useCallback(async () => { const r = await fn(); if (r.ok) { setData(r.data); setErr(null); } else setErr({ code: r.code, text: r.error }); }, [fn]);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  return { data, err, load, setData };
}

/** A scrolling screen that refreshes on pull. */
export function Pull({ onRefresh, children }: { onRefresh: () => Promise<unknown> | void; children: ReactNode }) {
  const [on, setOn] = useState(false);
  return <ScrollView refreshControl={<RefreshControl refreshing={on} onRefresh={async () => { setOn(true); await onRefresh(); setOn(false); }} />}><Screen>{children}</Screen></ScrollView>;
}

/** The loading, offline and error states of a screen; draws `children` once the data is here. */
export function Loaded({ ready, err, load, children }: { ready: boolean; err: { code: string; text: string } | null; load: () => void; children: ReactNode }) {
  if (ready) return <>{children}</>;
  if (!err) return <Screen><Skeleton rows={5} /></Screen>;
  return <Screen><Empty title={err.code === 'offline' ? 'You are offline' : err.code === 'not_found' ? 'Not found' : 'This did not load'} body={err.text} /><Button title="Try again" onPress={load} /></Screen>;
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
export const Msg = ({ m }: { m: { kind: 'ok' | 'bad'; text: string } | null }) => (m ? <Note kind={m.kind}>{m.text}</Note> : null);

/** A picture the server sends as bytes: the phone adds the token. */
export function AuthImage({ file, alt, ratio = 4 / 3 }: { file: FileRef; alt: string; ratio?: number }) {
  const { c } = useTheme();
  const [src, setSrc] = useState<{ uri: string; headers: Record<string, string> } | null>(null);
  useEffect(() => { imageSource(file).then(setSrc); }, [file.path, file.as]);   // eslint-disable-line react-hooks/exhaustive-deps
  return <View style={{ aspectRatio: ratio, backgroundColor: c.surface, borderRadius: radius.inner, overflow: 'hidden' }}>{src ? <Image source={src} accessibilityLabel={alt} style={{ flex: 1 }} resizeMode="contain" /> : null}</View>;
}

/** A yes or no. */
export function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m, minHeight: 44 }}>
      <Text style={{ flex: 1, fontSize: 16, color: c.text }}>{label}</Text>
      <Switch value={value} onValueChange={onChange} accessibilityLabel={label} />
    </View>
  );
}

/** One choice from a short list, in a bottom sheet. */
export function Pick({ label, value, options, onChange }: { label: string; value: string; options: Array<[string, string]>; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Row title={label} detail={options.find(([v]) => v === value)?.[1] ?? 'Choose'} trailing="Change" onPress={() => setOpen(true)} />
      <Sheet open={open} onClose={() => setOpen(false)} title={label}>
        {options.map(([v, t]) => <Row key={v} title={t} trailing={v === value ? 'Chosen' : undefined} onPress={() => { onChange(v); setOpen(false); }} />)}
      </Sheet>
    </>
  );
}

/** A list with the pull actions: pull a little for search, further for the filters. */
export function PullList<T>({ title, rows, load, render, rowKey, match, filters, empty, header, offline }: {
  title: string; rows: T[] | null; load: () => Promise<unknown>; render: (r: T, i: number) => ReactNode; rowKey: (r: T) => string; match: (r: T, q: string) => boolean;
  filters?: Array<{ id: string; label: string; keep: (r: T) => boolean }>; empty: { title: string; body: string }; header?: ReactNode; offline?: string | null;
}) {
  const [q, setQ] = useState(''); const [find, setFind] = useState(false); const [f, setF] = useState<string>('');
  const keep = filters?.find((x) => x.id === f)?.keep;
  const shown = (rows ?? []).filter((r) => (!keep || keep(r)) && (!q.trim() || match(r, q.trim().toLowerCase())));
  return (
    <PullActionsList
      data={shown} keyExtractor={rowKey} contentContainerStyle={{ padding: space.l, gap: space.m }} onRefresh={load} hasSearch onSearch={() => setFind(true)}
      actions={filters?.map((x) => ({ id: x.id, label: x.label }))} onAction={(id) => setF((cur) => (cur === id ? '' : id))}
      header={<View style={{ gap: space.m }}><H1>{title}</H1>{offline ? <Note kind="bad">{offline}</Note> : null}{header}
        {find ? <Field label="Search" value={q} onChangeText={setQ} autoFocus returnKeyType="search" /> : null}
        {f ? <P quiet>Showing: {filters?.find((x) => x.id === f)?.label}. Pull and pick it again to show all.</P> : null}</View>}
      ListEmptyComponent={rows === null ? <Skeleton rows={4} /> : <Empty title={q || f ? 'Nothing matches' : empty.title} body={q || f ? 'Clear the search or the filter.' : empty.body} />}
      renderItem={({ item, index }) => <Enter index={index}>{render(item, index)}</Enter>} />
  );
}
export { Card };
