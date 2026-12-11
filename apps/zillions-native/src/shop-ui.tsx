// Small pieces the shop screens share, built only from the kit's components (Button, Card, Row, Field, Note): choice
// rows, a quantity stepper, a money table and the loading, error and empty states every screen needs.
import { useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { Button, Card, Empty, H1, Note, P, Pressy, Screen, Skeleton, useTheme } from './ui';
import { HIT, space, type } from './theme';
import { useGo } from './nav';

/** One of several, as buttons in a wrapping row: the chosen one is solid, the others are quiet. */
export function Choices<T extends string | number>({ options, value, onChange, label }: { options: Array<{ value: T; label: string; hint?: string }>; value: T; onChange: (v: T) => void; label: string }) {
  const { c } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ gap: space.xs }}>
      <Text style={{ fontSize: type.small, fontWeight: '600', color: c.text2 }}>{label}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {options.map((o) => (
          <View key={String(o.value)} style={{ minWidth: 72 }} accessibilityState={{ selected: o.value === value }}>
            <Button title={o.hint ? `${o.label}\n${o.hint}` : o.label} kind={o.value === value ? 'primary' : 'quiet'} onPress={() => onChange(o.value)} />
          </View>
        ))}
      </View>
    </View>
  );
}

/** Several of many (at least `min` stay on). */
export function Toggles({ options, value, onToggle, label, hint }: { options: Array<{ value: string; label: string }>; value: string[]; onToggle: (v: string) => void; label: string; hint?: string }) {
  const { c } = useTheme();
  return (
    <View accessibilityLabel={label} style={{ gap: space.xs }}>
      <Text style={{ fontSize: type.small, fontWeight: '600', color: c.text2 }}>{label}{hint ? ` ${hint}` : ''}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {options.map((o) => (
          <View key={o.value} accessibilityState={{ checked: value.includes(o.value) }}>
            <Button title={o.label} kind={value.includes(o.value) ? 'accent' : 'quiet'} onPress={() => onToggle(o.value)} />
          </View>
        ))}
      </View>
    </View>
  );
}

/** A quantity: minus, the number, plus. */
export function Stepper({ label, value, onChange, step = 1 }: { label: string; value: number; onChange: (n: number) => void; step?: number }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
      <Text style={{ width: 48, fontSize: type.body, fontWeight: '600', color: c.text }}>{label}</Text>
      <View style={{ width: 56 }}><Button title="-" kind="quiet" onPress={() => onChange(Math.max(0, value - step))} /></View>
      <Text accessibilityLabel={`${label} quantity`} style={{ minWidth: 40, textAlign: 'center', fontSize: type.body, color: c.text }}>{value}</Text>
      <View style={{ width: 56 }}><Button title="+" kind="quiet" onPress={() => onChange(value + step)} /></View>
    </View>
  );
}

/** A colour swatch (the colour is data from the product, not a style). */
export function Swatch({ hex, label, on, onPress }: { hex: string; label: string; on: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressy onPress={onPress} label={label}>
      <View style={{ width: HIT, height: HIT, alignItems: 'center', justifyContent: 'center' }}>
        <View accessibilityState={{ selected: on }} style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: hex, borderWidth: on ? 3 : 1, borderColor: on ? c.accent : c.line }} />
      </View>
    </Pressy>
  );
}

/** Label and money on one line; bold for a total. */
export function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}>
      <Text style={{ flex: 1, fontSize: type.body, color: strong ? c.text : c.text2, fontWeight: strong ? '700' : '400' }}>{label}</Text>
      <Text style={{ fontSize: type.body, color: c.text, fontWeight: strong ? '700' : '600' }}>{value}</Text>
    </View>
  );
}

/** A progress bar to free shipping. */
export function Bar({ pct }: { pct: number }) {
  const { c } = useTheme();
  return <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }} style={{ height: 6, borderRadius: 3, backgroundColor: c.surface, overflow: 'hidden' }}><View style={{ width: `${Math.min(100, Math.max(0, pct))}%`, height: 6, backgroundColor: c.accent }} /></View>;
}

/** The loading, error and empty states of a screen that loads one thing. */
export function Loaded({ busy, err, hasData, retry, children, skeleton = 4 }: { busy: boolean; err: { text: string; code: string } | null; hasData: boolean; retry: () => void; children: ReactNode; skeleton?: number }) {
  const go = useGo();
  if (!hasData && busy) return <Screen><Skeleton rows={skeleton} /></Screen>;
  if (!hasData) {
    const off = err?.code === 'offline';
    return (
      <Screen>
        <Empty title={err?.code === 'not_found' ? 'This page is not available' : off ? 'You are offline' : 'This did not load'} body={off ? 'Check your signal and try again.' : err?.text} />
        {err?.code === 'not_found' ? <Button title="Back to the shop" onPress={() => go('/catalog')} /> : <Button title="Try again" onPress={retry} busy={busy} />}
      </Screen>
    );
  }
  return <>{err ? <Screen scroll={false} pad={false}><Note kind="warn">Showing the last copy. {err.text}</Note></Screen> : null}{children}</>;
}

/** The page a link leads to once it is done: a title and a few plain words. */
export function Done({ title, body, action, onAction }: { title: string; body: string; action?: string; onAction?: () => void }) {
  return <Screen><H1>{title}</H1><P>{body}</P>{action && onAction ? <Button title={action} onPress={onAction} /> : null}</Screen>;
}

/** A form that sends: shows what is missing beside the button and keeps what was typed. */
export function useSend() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);
  return { busy, msg, setMsg, run: async <T,>(fn: () => Promise<{ ok: true; data: T } | { ok: false; error: string }>, done?: (d: T) => void) => { setBusy(true); setMsg(null); const r = await fn(); setBusy(false); if (r.ok) done?.(r.data); else setMsg({ kind: 'bad', text: r.error }); return r; } };
}

