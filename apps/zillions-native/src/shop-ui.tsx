// Small pieces the shop screens share, built only from the kit's components (Button, Card, Row, Field, Note): choice
// rows, a quantity stepper, a money table and the loading, error and empty states every screen needs.
import { cad } from './shop-session';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { fit } from '@almash/kit/select/match';
import { Button, Empty, Field, H1, Note, P, Pressy, Row, Screen, Sheet, Skeleton, useTheme, Said } from './ui';
import { brand, font, HIT, space, type } from './theme';
import { useFrame } from './frame';
import { useGo } from './nav';

const Label = ({ children }: { children: ReactNode }) => { const { c } = useTheme(); return <Text style={{ fontSize: type.small, fontFamily: font.sub, letterSpacing: 1.2, textTransform: 'uppercase', color: c.accentInk }}>{children}</Text>; };
function Choice({ title, hint, on, onPress, role }: { title: string; hint?: string; on: boolean; onPress: () => void; role: 'radio' | 'checkbox' }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole={role} accessibilityLabel={hint ? `${title}, ${hint}` : title} accessibilityState={role === 'radio' ? { selected: on } : { checked: on }} onPress={onPress}
      style={{ minHeight: HIT, minWidth: 56, paddingHorizontal: space.m, paddingVertical: space.s, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: on ? c.text : c.line, backgroundColor: on ? c.text : c.card }}>
      <Text style={{ fontFamily: font.sub, fontSize: type.label, textAlign: 'center', color: on ? c.bg : c.text }}>{title}</Text>
      {hint ? <Text style={{ fontFamily: font.body, fontSize: type.tiny, textAlign: 'center', color: on ? c.bg : c.text2 }}>{hint}</Text> : null}
    </Pressable>
  );
}

/** One of several: a wrapping row of boxes, or for a long list (provinces) one line that opens a sheet. */
export function Choices<T extends string | number>({ options, value, onChange, label }: { options: Array<{ value: T; label: string; hint?: string }>; value: T; onChange: (v: T) => void; label: string }) {
  const [open, setOpen] = useState(false); const [q, setQ] = useState('');
  const close = () => { setOpen(false); setQ(''); };
  if (options.length > 10) return (
    <>
      <Row title={label} detail={options.find((o) => o.value === value)?.label ?? 'Choose'} trailing="Change" onPress={() => setOpen(true)} />
      <Sheet open={open} onClose={close} title={label}>
        <Field label="Search" value={q} onChangeText={setQ} autoCorrect={false} returnKeyType="search" />
        {fit(options, q, (o) => o.label).map((o) => <Row key={String(o.value)} title={o.label} detail={o.hint} trailing={o.value === value ? 'Chosen' : undefined} onPress={() => { onChange(o.value); close(); }} />)}
      </Sheet>
    </>
  );
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ gap: space.s }}>
      <Label>{label}</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: options.every((o) => o.label.length < 2) ? space.xs : space.s }}>{options.map((o) => <Choice key={String(o.value)} role="radio" title={o.label} hint={o.hint} on={o.value === value} onPress={() => onChange(o.value)} />)}</View>
    </View>
  );
}

/** Several of many (at least `min` stay on). */
export function Toggles({ options, value, onToggle, label, hint }: { options: Array<{ value: string; label: string }>; value: string[]; onToggle: (v: string) => void; label: string; hint?: string }) {
  return (
    <View accessibilityLabel={label} style={{ gap: space.s }}>
      <Label>{label}{hint ? ` ${hint}` : ''}</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{options.map((o) => <Choice key={o.value} role="checkbox" title={o.label} on={value.includes(o.value)} onPress={() => onToggle(o.value)} />)}</View>
    </View>
  );
}

/** A quantity: minus, the number (type it for a big order), plus. */
export function Stepper({ label, value, onChange, step = 1, least = 0 }: { label: string; value: number; onChange: (n: number) => void; step?: number; /** it stops here */ least?: number }) {
  const { c } = useTheme();
  const box = { minHeight: HIT, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center' } as const;
  const side = (sign: string, what: string, n: number) => <Pressable accessibilityRole="button" accessibilityLabel={`${what} ${label}`} disabled={n < 0} onPress={() => onChange(n)} style={[box, { width: 52, opacity: n < 0 ? 0.4 : 1 }]}><Text style={{ fontSize: 20, color: c.text, fontFamily: font.sub }}>{sign}</Text></Pressable>;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
      <Text style={{ flex: 1, fontSize: type.body, fontFamily: font.bodyBold, color: c.text }}>{label}</Text>
      {side('-', 'Fewer', value <= least ? -1 : Math.max(least, value - step))}
      <TextInput accessibilityLabel={`${label} quantity`} value={value ? String(value) : ''} placeholder="0" placeholderTextColor={c.text2} selectTextOnFocus keyboardType="number-pad" maxLength={5} onChangeText={(t) => onChange(parseInt(t.replace(/\D/g, ''), 10) || 0)}
        style={[box, { width: 76, textAlign: 'center', fontSize: type.input, fontFamily: font.body, color: c.text }]} />
      {side('+', 'More', value + step)}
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
      <Text style={{ flex: 1, fontSize: type.body, color: strong ? c.text : c.text2, fontFamily: strong ? font.bodyBold : font.body }}>{label}</Text>
      <Text style={{ fontSize: type.body, color: c.text, fontFamily: font.bodyBold }}>{value}</Text>
    </View>
  );
}

/** How far an order is: a red line over each step it has reached. */
export function Steps({ steps, at }: { steps: string[]; at: number }) {
  const { c } = useTheme(); const { room, max, grow } = useFrame();
  // a step is as wide as its longest word: with large words or a narrow window they stand two in a row
  const word = Math.max(...steps.flatMap((s) => s.split(' ')).map((x) => x.length)) * 7 * Math.min(grow, 1.2), one = (Math.min(room, max) - space.l * 2) / steps.length - space.s;
  return (
    <View accessible accessibilityLabel={`Order progress: ${steps[at]}`} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
      {steps.map((s, i) => <View key={`${s}${word > one}`} style={{ flexGrow: 1, flexBasis: word > one ? '40%' : 0, borderTopWidth: 4, borderTopColor: i <= at ? c.accent : c.line, paddingTop: space.xs }}><Text maxFontSizeMultiplier={1.2} style={{ fontSize: type.small, fontFamily: font.sub, color: i <= at ? c.text : c.text2 }}>{s}</Text></View>)}
    </View>
  );
}

/** How far along something is: a progress bar, or with `still` a bar of a chart whose words stand beside it. */
export function Bar({ pct, still }: { pct: number; still?: boolean }) {
  const { c } = useTheme();
  return <View {...(still ? {} : { accessibilityRole: 'progressbar' as const, accessibilityValue: { min: 0, max: 100, now: Math.round(pct) } })} style={{ height: 6, backgroundColor: c.surface, overflow: 'hidden' }}><View style={{ width: `${Math.min(100, Math.max(0, pct))}%`, height: 6, backgroundColor: c.accent }} /></View>;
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
  return <>{err && err.code !== 'offline' ? <Note kind="warn">Showing the last copy. {err.text}</Note> : null}{children}</>;
}

/** The page a link leads to once it is done: a title and a few plain words. */
export function Done({ title, body, action, onAction }: { title: string; body: string; action?: string; onAction?: () => void }) {
  return <Screen><H1>{title}</H1><Said ok>{body}</Said>{action && onAction ? <Button title={action} onPress={onAction} /> : null}</Screen>;
}

/** A form that sends: shows what is missing beside the button and keeps what was typed. */
/** `typed` is the form: what was refused is no longer true once somebody types on, so the message goes. */
export function useSend(typed?: unknown) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);
  useEffect(() => { setMsg((m) => (m?.kind === 'bad' ? null : m)); }, [typed]);
  return { busy, msg, setMsg, run: async <T,>(fn: () => Promise<{ ok: true; data: T } | { ok: false; error: string }>, done?: (d: T) => void) => { setBusy(true); setMsg(null); const r = await fn(); setBusy(false); if (r.ok) done?.(r.data); else setMsg({ kind: 'bad', text: r.error }); return r; } };
}

interface Priced { promo_code: string | null; member_discount?: boolean; discount_cents: number; paid_cents: number; refunded_cents: number; owed_cents: number; credit_cents: number; /** missing in an answer this phone kept from before the release */ charges?: Array<{ id: string; what: string; amount_cents: number }> }
/** What was added to the price of an order after it was made (the site's OrderSummary). */
export const Added = ({ o }: { o: Priced }) => <>{o.charges?.filter((x) => x.amount_cents > 0).map((x) => <Line key={x.id} strong label={x.what} value={cad(x.amount_cents)} />)}</>;
/** The discount of the order, then what was taken off later, each by its name. */
export function Off({ o }: { o: Priced }) {
  const less = (o.charges ?? []).filter((x) => x.amount_cents < 0), discount = o.discount_cents + less.reduce((n, x) => n + x.amount_cents, 0);
  return <>{discount > 0 ? <Line label={`Discount${o.promo_code ? ` (${o.promo_code})` : o.member_discount ? ' (Zillions Rewards)' : ''}`} value={`-${cad(discount)}`} /> : null}{less.map((x) => <Line key={x.id} label={x.what} value={`-${cad(-x.amount_cents)}`} />)}</>;
}
/** Under the total: paid, refunded, still to pay, comes back. */
export const Rest = ({ o }: { o: Priced }) => (
  <>
    {o.paid_cents > 0 && (!!o.charges?.length || o.owed_cents > 0) ? <Line label="Paid" value={cad(o.paid_cents)} /> : null}
    {o.refunded_cents > 0 ? <Line label="Refunded" value={cad(o.refunded_cents)} /> : null}
    {o.paid_cents > 0 && o.owed_cents > 0 ? <Line strong label="Still to pay" value={cad(o.owed_cents)} /> : null}
    {o.credit_cents > 0 ? <Line strong label="Comes back" value={cad(o.credit_cents)} /> : null}
  </>
);
