// The app's look, the same as the website's: Bebas Neue headings, Barlow text, square boxes, red buttons with white words.
// Behaviour (press squash, reveal, skeleton, photo, theme, haptics) is the kit's; only the pieces whose look is
// Zillions' own are drawn here, once, and every screen imports them from this file.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Keyboard, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Switch as RNSwitch, Text, TextInput, useWindowDimensions, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemeProvider as KitTheme, useTheme } from '@almash/kit/native-app/theme';
import { Pressy, Reveal, Skeleton as KitSkeleton } from '@almash/kit/native-app/ui';
import { useLayout } from '@almash/kit/native-app/Layout';
import { brand, font, HIT, space, type, zillionsTheme } from './theme';

export { Photo, Pressy, Reveal, success } from '@almash/kit/native-app/ui';
export { useTheme } from '@almash/kit/native-app/theme';
export const ThemeProvider = ({ children }: { children: ReactNode }) => <KitTheme theme={zillionsTheme}>{children}</KitTheme>;
export const Enter = ({ index, children }: { index: number; children: ReactNode }) => <Reveal i={index}>{children}</Reveal>;
export const Skeleton = ({ rows = 3, height }: { rows?: number; height?: number }) => <KitSkeleton lines={rows} height={height} />;

/** The newest version of a callback behind one that never changes: the kit's pull gesture keeps the first one it is given. */
export function useLatest<A extends unknown[], R>(fn: (...a: A) => R): (...a: A) => R {
  const r = useRef(fn);
  r.current = fn;
  return useCallback((...a: A) => r.current(...a), []);
}

export function Button({ title, onPress, kind = 'primary', busy = false, disabled = false, tone = 'page', on }: { title: string; onPress: () => void | Promise<unknown>; kind?: 'primary' | 'accent' | 'quiet'; busy?: boolean; disabled?: boolean; tone?: 'page' | 'dark'; on?: boolean }) {
  const { c } = useTheme();
  const solid = kind !== 'quiet';
  const fg = solid || tone === 'dark' ? brand.white : c.text;
  return (
    <View accessibilityState={{ disabled: disabled || busy, busy, ...(on === undefined ? {} : { selected: on }) }}>
      <Pressy onPress={onPress} disabled={disabled || busy} label={title}>
        <View style={[s.btn, { backgroundColor: solid ? brand.red : 'transparent', borderColor: solid ? brand.red : tone === 'dark' ? 'rgba(255,255,255,0.4)' : c.text, opacity: disabled ? 0.45 : 1 }]}>
          {busy ? <ActivityIndicator color={fg} /> : <Text style={[s.btnText, { color: fg }]}>{title}</Text>}
        </View>
      </Pressy>
    </View>
  );
}

export function Field(p: TextInputProps & { label: string; error?: string }) {
  const { c } = useTheme();
  const [on, setOn] = useState(false);
  return (
    <View style={{ gap: space.xs }}>
      <Text style={[s.label, { color: c.accentInk }]}>{p.label}</Text>
      <TextInput placeholderTextColor={c.text2} accessibilityLabel={p.label} {...p} onFocus={(e) => { setOn(true); p.onFocus?.(e); }} onBlur={(e) => { setOn(false); p.onBlur?.(e); }}
        style={[s.input, { color: c.text, borderColor: p.error ? c.bad : on ? c.accent : c.line, backgroundColor: c.card }, p.multiline ? { minHeight: 96, textAlignVertical: 'top' } : null, p.style]} />
      {p.error ? <Text accessibilityLiveRegion="polite" style={{ color: c.bad, fontSize: type.small, fontFamily: font.body }}>{p.error}</Text> : null}
    </View>
  );
}

/** A page of the app: it scrolls, keeps the field in use above the keyboard and, with `onRefresh`, refreshes on a pull. */
export function Screen({ children, scroll = true, pad = true, onRefresh }: { children: ReactNode; scroll?: boolean; pad?: boolean; onRefresh?: () => Promise<unknown> | void }) {
  const { c } = useTheme(); const { max } = useLayout();
  const [busy, setBusy] = useState(false);
  const inner = { padding: pad ? space.l : 0, gap: space.m, width: '100%', maxWidth: max, alignSelf: 'center' } as const;
  if (!scroll) return <View style={[{ backgroundColor: c.bg }, inner]}>{children}</View>;
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={[inner, { paddingBottom: pad ? space.xxl : 0 }]} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets
      refreshControl={onRefresh ? <RefreshControl refreshing={busy} tintColor={c.accent} colors={[brand.red]} onRefresh={async () => { setBusy(true); try { await onRefresh(); } finally { setBusy(false); } }} /> : undefined}>{children}</ScrollView>
  );
}
export function Card({ children, onPress, label }: { children: ReactNode; onPress?: () => void; label?: string }) {
  const { c } = useTheme();
  const body = <View style={[s.card, { backgroundColor: c.card, borderColor: c.line }]}>{children}</View>;
  return onPress ? <Pressy onPress={onPress} label={label}>{body}</Pressy> : body;
}
/** The small red words above a heading (the site's label-red). */
export function Kicker({ children, dark }: { children: ReactNode; dark?: boolean }) { const { c } = useTheme(); return <Text style={[s.label, { color: dark ? brand.redOnDark : c.accentInk }]}>{children}</Text>; }
export function H1({ children }: { children: ReactNode }) { const { c } = useTheme(); return <Text accessibilityRole="header" style={{ fontFamily: font.display, fontSize: type.h1, lineHeight: 42, letterSpacing: 2, textTransform: 'uppercase', color: c.text }}>{children}</Text>; }
export function H2({ children }: { children: ReactNode }) { const { c } = useTheme(); return <Text accessibilityRole="header" style={{ fontFamily: font.display, fontSize: type.h2, lineHeight: 28, letterSpacing: 1.2, textTransform: 'uppercase', color: c.text, marginTop: space.xs }}>{children}</Text>; }
export function P({ children, quiet, bold }: { children: ReactNode; quiet?: boolean; bold?: boolean }) { const { c } = useTheme(); return <Text style={{ fontFamily: bold ? font.bodyBold : font.body, fontSize: type.body, lineHeight: 23, color: quiet ? c.text2 : c.text }}>{children}</Text>; }
export function Note({ kind, children }: { kind: 'ok' | 'warn' | 'bad'; children: ReactNode }) {
  const { c } = useTheme();
  return <View accessibilityLiveRegion="polite" style={{ borderLeftWidth: 4, borderLeftColor: c[kind], backgroundColor: c.surface, padding: space.m }}><Text style={{ fontFamily: font.body, fontSize: type.body, lineHeight: 22, color: c[kind] }}>{children}</Text></View>;
}
export function Badge({ children, kind = 'accent' }: { children: ReactNode; kind?: 'accent' | 'ok' | 'warn' | 'bad' }) {
  const { c } = useTheme();
  const fg = kind === 'accent' ? c.text : c[kind];
  return <View style={[s.badge, { borderColor: fg }]}><Text style={{ color: fg, fontSize: type.tiny, fontFamily: font.sub, letterSpacing: 0.6, textTransform: 'uppercase' }}>{children}</Text></View>;
}

/** One of several in a line that scrolls sideways: filters and long lists of choices never fill the screen. */
export function Chips<T extends string | number>({ options, value, onChange, label }: { options: Array<{ value: T; label: string }>; value: T | undefined; onChange: (v: T) => void; label: string }) {
  const { c } = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" accessibilityRole="radiogroup" accessibilityLabel={label} style={{ marginHorizontal: -space.l, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: space.l, gap: space.s }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressy key={String(o.value)} label={o.label} onPress={() => onChange(o.value)}>
            <View accessibilityState={{ selected: on }} style={[s.chip, { backgroundColor: on ? brand.red : c.card, borderColor: on ? brand.red : c.line }]}><Text style={{ color: on ? brand.white : c.text, fontFamily: font.sub, fontSize: 15 }}>{o.label}</Text></View>
          </Pressy>
        );
      })}
    </ScrollView>
  );
}

/** A row in a list: title, detail and trailing words in full; the whole row is one tap target. */
export function Row({ title, detail, trailing, badge, onPress }: { title: string; detail?: string; trailing?: string; badge?: ReactNode; onPress?: () => void }) {
  const { c } = useTheme();
  const body = (
    <View style={[s.row, { borderColor: c.line }]}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: c.text, fontSize: type.body, fontFamily: font.bodyBold }}>{title}</Text>
        {detail ? <Text style={{ color: c.text2, fontSize: type.small, lineHeight: 20, fontFamily: font.body }}>{detail}</Text> : null}
        {badge ? <View style={{ paddingTop: 4 }}>{badge}</View> : null}
      </View>
      {trailing ? <Text style={{ color: c.text2, fontSize: type.small, fontFamily: font.bodyBold, maxWidth: '45%', textAlign: 'right' }}>{trailing}</Text> : null}
      {onPress ? <Text accessible={false} style={{ color: c.accent, fontSize: 20 }}>›</Text> : null}
    </View>
  );
  return onPress ? <Pressy onPress={onPress} role="link" label={[title, detail, trailing].filter(Boolean).join(', ')}>{body}</Pressy> : body;
}

export function Empty({ title, body }: { title: string; body?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ paddingVertical: space.xl, gap: space.s, alignItems: 'center' }}>
      <Text accessibilityRole="header" style={{ fontFamily: font.display, fontSize: type.h2, lineHeight: 28, letterSpacing: 1.2, textTransform: 'uppercase', color: c.text, textAlign: 'center' }}>{title}</Text>
      {body ? <Text style={{ fontFamily: font.body, fontSize: type.body, lineHeight: 23, color: c.text2, textAlign: 'center' }}>{body}</Text> : null}
    </View>
  );
}

export function Switch(p: { value: boolean; onValueChange: (v: boolean) => void; disabled?: boolean; accessibilityLabel: string }) {
  const { c } = useTheme();
  return <RNSwitch {...p} trackColor={{ true: brand.red, false: c.line }} thumbColor={brand.white} ios_backgroundColor={c.line} style={p.disabled ? { opacity: 0.5 } : undefined} />;
}

/** A bottom sheet. What is in it scrolls, stays above the keyboard and clear of the home bar, and is never wider than a phone on a tablet. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const { c, reduce } = useTheme();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const box = useRef<View>(null);
  const [lift, setLift] = useState(0);
  useEffect(() => {
    if (!open) { setLift(0); return; }
    // how much of the sheet the keyboard covers; 0 where Android already made the window smaller
    const show = Keyboard.addListener('keyboardDidShow', (e) => box.current?.measureInWindow((_x, y, _w, h) => setLift((was) => Math.max(0, y + h + was - e.endCoordinates.screenY))));
    const hide = Keyboard.addListener('keyboardDidHide', () => setLift(0));
    return () => { show.remove(); hide.remove(); };
  }, [open]);
  return (
    <Modal visible={open} transparent animationType={reduce ? 'none' : 'slide'} onRequestClose={onClose} supportedOrientations={['portrait', 'portrait-upside-down', 'landscape']}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close" style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' }} onPress={onClose} />
      <View ref={box} style={{ marginBottom: lift, width: '100%', maxWidth: 640, alignSelf: 'center', maxHeight: Math.max(240, (height - lift) * 0.88), backgroundColor: c.card, borderTopWidth: 4, borderTopColor: brand.red }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingHorizontal: space.l, paddingTop: space.m }}>
          <View style={{ flex: 1 }}><H2>{title}</H2></View>
          <View style={{ minWidth: 88 }}><Button title="Close" kind="quiet" onPress={onClose} /></View>
        </View>
        <ScrollView style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.l, gap: space.m, paddingBottom: space.l + (lift ? 0 : insets.bottom) }}>{children}</ScrollView>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  btn: { minHeight: HIT + 4, paddingHorizontal: space.l, paddingVertical: space.m, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 15, fontFamily: font.sub, textAlign: 'center', textTransform: 'uppercase', letterSpacing: 1.2 },
  label: { fontSize: type.small, fontFamily: font.sub, textTransform: 'uppercase', letterSpacing: 1.2 },
  input: { minHeight: HIT, fontSize: type.input, fontFamily: font.body, paddingHorizontal: space.m, paddingVertical: space.s, borderWidth: 1 },
  card: { borderWidth: 1, padding: space.l, gap: space.s },
  badge: { alignSelf: 'flex-start', borderWidth: 1, paddingHorizontal: space.s, paddingVertical: 2 },
  chip: { minHeight: HIT, paddingHorizontal: space.m, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.m, minHeight: HIT, borderBottomWidth: 1 }
});
