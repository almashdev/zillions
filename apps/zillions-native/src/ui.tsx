// The app's look, the same as the website's: Bebas Neue headings, Barlow text, square boxes, red buttons with white words.
// Behaviour (press squash, reveal, skeleton, photo, theme, haptics) is the kit's; only the pieces whose look is
// Zillions' own are drawn here, once, and every screen imports them from this file.
import { useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { ActivityIndicator, Image, Keyboard, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Switch as RNSwitch, Text, TextInput, View, useWindowDimensions, type GestureResponderEvent, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemeProvider as KitTheme, useTheme } from '@almash/kit/native-app/theme';
import { typingFor } from '@almash/kit/native-app/typing';
import { useBarMoved } from '@almash/kit/native-app/bar';
import { Pressy, Reveal, Skeleton as KitSkeleton, useAmount } from '@almash/kit/native-app/ui';
import { useFrame } from './frame';
import { packed } from './frame-size';
import { usePageTitle } from './page-top';
import { StayScroll } from './stay';
import { brand, font, HIT, space, type, zillionsTheme } from './theme';

import { Done } from '@almash/kit/native-app/Done';
import { voice } from '@almash/kit/native-app/voice-slot';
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
        <View style={[s.btn, { backgroundColor: solid ? brand.red : 'transparent', borderColor: solid ? brand.red : tone === 'dark' ? brand.whiteLine : c.text, opacity: disabled ? 0.45 : 1 }]}>
          {busy ? <ActivityIndicator color={fg} /> : <Text maxFontSizeMultiplier={GROW} style={[s.btnText, { color: fg }]}>{title}</Text>}
        </View>
      </Pressy>
    </View>
  );
}

export function Field({ speak = true, ...p }: TextInputProps & { label: string; error?: string; /** "Speak instead of typing" under a long box; off for a list of lines */ speak?: boolean }) {
  const Speak = voice.parts?.Speak;
  const { c } = useTheme(), amount = useAmount(p);
  const [on, setOn] = useState(false), low = useWindowDimensions().height < 500;   // a closed folding phone on its side: the button below stays above the keyboard
  return (
    <View style={{ gap: space.xs }}>
      <Text style={[s.label, { color: c.accentInk }]}>{p.label}</Text>
      <TextInput placeholderTextColor={c.text2} accessibilityLabel={p.label} {...typingFor(p.label)} {...p} {...amount} onFocus={(e) => { setOn(true); p.onFocus?.(e); }} onBlur={(e) => { setOn(false); p.onBlur?.(e); }}
        style={[s.input, { color: c.text, borderColor: p.error ? c.bad : on ? c.accent : c.line, backgroundColor: c.card }, p.multiline ? { minHeight: low ? 64 : 96, textAlignVertical: 'top' } : null, p.style]} />
      {Speak && p.multiline && speak && p.value !== undefined && p.onChangeText && p.editable !== false ? <Speak value={p.value} onText={p.onChangeText} max={p.maxLength} /> : null}
      {p.error ? <Text accessibilityLiveRegion="polite" style={{ color: c.bad, fontSize: type.small, fontFamily: font.body }}>{p.error}</Text> : null}
    </View>
  );
}

/** Larger text stops growing here where a word has to fit its place: headings, buttons and tabs. Reading text has no stop. */
const GROW = 1.6;

/** A page of the app: it scrolls, keeps the field in use above the keyboard and, with `onRefresh`, refreshes on a pull.
 *  `wide` is for a page whose parts stand side by side where there is room (Pair, Cols). */
export function Screen({ children, wide = false, bleed = false, onRefresh, list, onY, aside = false }: { children: ReactNode; wide?: boolean; /** the page reaches under the strips the phone keeps free at its sides; what it holds stays clear of them */ bleed?: boolean; onRefresh?: () => Promise<unknown> | void; list?: Ref<ComponentRef<typeof ScrollView>>; onY?: (y: number) => void; /** the second column: the bar follows the first */ aside?: boolean }) {
  const { c } = useTheme(); const f = useFrame();
  const [busy, setBusy] = useState(false);
  const left = bleed ? f.left : 0, right = bleed ? f.right : 0;
  const bar = useBarMoved(), moved = aside ? undefined : bar;
  const Scroll = onY ? ScrollView : StayScroll;   // a page that asks for its place keeps it itself (Product)
  return (
    <Scroll contentInsetAdjustmentBehavior="automatic" /* iOS adds what the home bar covers, so the page runs under it */ ref={list} onScroll={(e) => { const y = e.nativeEvent.contentOffset.y; onY?.(y); moved?.(y); }} scrollEventThrottle={32} style={{ flex: 1, backgroundColor: c.bg, marginLeft: -left, marginRight: -right }} contentContainerStyle={{ padding: space.l, paddingLeft: left + space.l, paddingRight: right + space.l, paddingBottom: space.xxl, gap: space.m, width: '100%', maxWidth: (wide ? f.wide : f.max) + left + right, alignSelf: 'center' }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets
      refreshControl={onRefresh ? <RefreshControl refreshing={busy} tintColor={c.accent} colors={[brand.red]} onRefresh={async () => { setBusy(true); try { await onRefresh(); } finally { setBusy(false); } }} /> : undefined}>{children}</Scroll>
  );
}
/** Two parts of a page: one under the other, or side by side where there is room. The same views either way, so what was typed stays. */
export function Pair({ children: [a, b] }: { children: [ReactNode, ReactNode] }) {
  // widths, not `flex`: when a phone is unfolded, iOS keeps the width a part had before `flex` was set, and the second part runs off the screen
  const { pair } = useFrame(); const part = { gap: space.m, width: pair ? '48.5%' : '100%' } as const;
  return <View style={{ flexDirection: pair ? 'row' : 'column', justifyContent: 'space-between', rowGap: space.m }}><View style={part}>{a}</View><View style={part}>{b}</View></View>;
}
/** Things of one kind in one column, or two where there is room. The same views either way. `pack`: cards of any height, each right under the one above it. */
export function Cols<T>({ items, id, render, gap = space.m, one = false, pack = false }: { items: readonly T[]; id: (t: T, i: number) => string; render: (t: T, i: number) => ReactNode; gap?: number; /** always one column: it sits in half a page already */ one?: boolean; pack?: boolean }) {
  const { pair: room } = useFrame(); const pair = room && !one;
  const [high, setHigh] = useState<Record<string, number>>({});
  const at = pack && pair ? packed(items.map((t, i) => high[id(t, i)]), gap) : null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', rowGap: gap, marginBottom: at ? -at.less : 0 }}>
      {items.map((t, i) => { const k = id(t, i); return (
        <View key={k} onLayout={pack ? (e) => { const h = e.nativeEvent.layout.height; setHigh((was) => (was[k] === h ? was : { ...was, [k]: h })); } : undefined} style={{ width: pair ? '48.5%' : '100%', transform: [{ translateY: at ? -at.up[i]! : 0 }] }}>{render(t, i)}</View>
      ); })}
    </View>
  );
}
export function Card({ children, onPress, label, fill }: { children: ReactNode; onPress?: () => void; label?: string; /** as tall as the card beside it */ fill?: boolean }) {
  const { c } = useTheme();
  const body = <View style={[s.card, { backgroundColor: c.card, borderColor: c.line }, fill ? { flexGrow: 1 } : null]}>{children}</View>;
  return onPress ? <Pressy onPress={onPress} label={label}>{body}</Pressy> : body;
}
/** The small red words above a heading (the site's label-red). */
export function Kicker({ children, dark }: { children: ReactNode; dark?: boolean }) { const { c } = useTheme(); return <Text style={[s.label, dark ? { color: brand.redOnDark, textAlign: 'center' } : { color: c.accentInk }]}>{children}</Text>; }
/** "T-shirt" never breaks after its hyphen: a word joiner that no eye sees holds it. */
const whole = (x: ReactNode): ReactNode => (typeof x === 'string' ? x.replace(/\bT-(?=s)/gi, 'T-\u2060') : Array.isArray(x) ? x.map(whole) : x);
export function H1({ children }: { children: ReactNode }) { const { c } = useTheme(); usePageTitle(children); return <Text accessibilityRole="header" maxFontSizeMultiplier={GROW} style={{ fontFamily: font.display, fontSize: type.h1, lineHeight: 42, letterSpacing: 2, textTransform: 'uppercase', color: c.text }}>{whole(children)}</Text>; }
export function H2({ children }: { children: ReactNode }) { const { c } = useTheme(); return <Text accessibilityRole="header" maxFontSizeMultiplier={GROW} style={{ fontFamily: font.display, fontSize: type.h2, lineHeight: 28, letterSpacing: 1.2, textTransform: 'uppercase', color: c.text, marginTop: space.xs }}>{whole(children)}</Text>; }
export function P({ children, quiet, bold }: { children: ReactNode; quiet?: boolean; bold?: boolean }) { const { c } = useTheme(); return <Text style={{ fontFamily: bold ? font.bodyBold : font.body, fontSize: type.body, lineHeight: 23, color: quiet ? c.text2 : c.text }}>{children}</Text>; }
export function Note({ kind, children }: { kind: 'ok' | 'warn' | 'bad'; children: ReactNode }) {
  const { c } = useTheme();
  return <View accessibilityLiveRegion="polite" style={{ borderLeftWidth: 4, borderLeftColor: c[kind], backgroundColor: c.surface, padding: space.m }}><Text style={{ fontFamily: font.body, fontSize: type.body, lineHeight: 22, color: c[kind] }}>{children}</Text></View>;
}
/** What came of a save: the tick when it is done, or why not. */
export const Said = ({ ok, children }: { ok: boolean; children: string }) => (ok ? <Done tap={false}>{children}</Done> : <Note kind="bad">{children}</Note>);
export function Badge({ children, kind = 'accent' }: { children: ReactNode; kind?: 'accent' | 'ok' | 'warn' | 'bad' }) {
  const { c } = useTheme();
  const fg = kind === 'accent' ? c.text : c[kind];
  return <View style={[s.badge, { borderColor: fg }]}><Text style={{ color: fg, fontSize: type.tiny, fontFamily: font.sub, letterSpacing: 0.3 }}>{typeof children === 'string' ? children.charAt(0).toUpperCase() + children.slice(1) : children}</Text></View>;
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
            <View accessibilityState={{ selected: on }} style={[s.chip, { backgroundColor: on ? c.text : c.card, borderColor: on ? c.text : c.line }]}><Text style={{ color: on ? c.bg : c.text, fontFamily: font.sub, fontSize: type.label }}>{o.label}</Text></View>
          </Pressy>
        );
      })}
    </ScrollView>
  );
}

/** A row in a list: title, detail and trailing words in full; the whole row is one tap target. */
export function Row({ title, detail, trailing, badge, onPress, image }: { /** a small picture at the left */ image?: string; title: string; detail?: string; trailing?: string; badge?: ReactNode; onPress?: () => void }) {
  const { c } = useTheme(); const { room, max, grow } = useFrame();
  // an email address or a web address that has no room at the side stands under the title, so it never breaks inside a word
  const under = !!trailing && Math.max(...trailing.split(/\s/).map((x) => x.length)) * 8 * grow > 0.45 * (Math.min(room, max) - space.l * 4);
  const body = (
    <View style={[s.row, { borderColor: c.line }]}>
      {image ? <Thumb key={image} uri={image} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: c.text, fontSize: type.body, fontFamily: font.bodyBold }}>{title}</Text>
        {detail ? <Text style={{ color: c.text2, fontSize: type.small, lineHeight: 20, fontFamily: font.body }}>{detail}</Text> : null}
        {under ? <Text style={{ color: c.text2, fontSize: type.small, lineHeight: 20, fontFamily: font.bodyBold }}>{trailing}</Text> : null}
        {badge ? <View style={{ paddingTop: 4 }}>{badge}</View> : null}
      </View>
      {trailing && !under ? <Text style={{ color: c.text2, fontSize: type.small, fontFamily: font.bodyBold, maxWidth: '45%', textAlign: 'right' }}>{trailing}</Text> : null}
      {onPress ? <Text accessible={false} style={{ color: c.accent, fontSize: 20 }}>›</Text> : null}
    </View>
  );
  return onPress ? <Pressy onPress={onPress} role="link" label={[title, detail, trailing].filter(Boolean).join(', ')}>{body}</Pressy> : body;
}

/** A row's picture. The row's words say what it is, so a screen reader passes it by; one that does not load leaves no box. */
function Thumb({ uri }: { uri: string }) {
  const { c } = useTheme();
  const [gone, setGone] = useState(false);
  if (gone) return null;
  return <Image source={{ uri }} accessibilityElementsHidden importantForAccessibility="no" onError={() => setGone(true)} style={[s.thumb, { backgroundColor: c.surface }]} resizeMode="cover" />;
}

export function Empty({ title, body }: { title: string; body?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ paddingVertical: space.xl, gap: space.s, alignItems: 'center' }}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={GROW} style={{ fontFamily: font.display, fontSize: type.h2, lineHeight: 28, letterSpacing: 1.2, textTransform: 'uppercase', color: c.text, textAlign: 'center' }}>{title}</Text>
      {body ? <Text style={{ fontFamily: font.body, fontSize: type.body, lineHeight: 23, color: c.text2, textAlign: 'center' }}>{body}</Text> : null}
    </View>
  );
}

export function Switch(p: { value: boolean; onValueChange: (v: boolean) => void; disabled?: boolean; accessibilityLabel: string }) {
  const { c } = useTheme();
  return <RNSwitch {...p} trackColor={{ true: brand.red, false: c.line }} thumbColor={brand.white} ios_backgroundColor={c.line} style={{ alignSelf: 'center', opacity: p.disabled ? 0.5 : 1 }} />;
}

/** A bottom sheet. What is in it scrolls, stays above the keyboard and clear of the home bar and the side bar, and is never
 *  wider than a page. A drag in it stays in it: the page that opened it hears touches from its own sheets too, and would
 *  take a drag down as its pull to refresh. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const { c, reduce } = useTheme();
  const { height, left, right, max } = useFrame();
  const insets = useSafeAreaInsets();
  const from = useRef(0);
  const drags = { onTouchStart: (e: GestureResponderEvent) => { from.current = e.nativeEvent.pageY; }, onMoveShouldSetResponder: (e: GestureResponderEvent) => Math.abs(e.nativeEvent.pageY - from.current) > 6, onResponderTerminationRequest: () => false };
  const box = useRef<ComponentRef<typeof View>>(null);
  const [lift, setLift] = useState(0);
  useEffect(() => {
    if (!open) { setLift(0); return; }
    // how much of the sheet the keyboard covers; 0 where Android already made the window smaller
    const show = Keyboard.addListener('keyboardDidShow', (e) => box.current?.measureInWindow((_x, y, _w, h) => setLift((was) => Math.max(0, y + h + was - e.endCoordinates.screenY))));
    const hide = Keyboard.addListener('keyboardDidHide', () => setLift(0));
    return () => { show.remove(); hide.remove(); };
  }, [open]);
  return (
    // style-allow: with Reduce Motion on, the sheet opens without moving
    <Modal visible={open} transparent animationType={reduce ? 'none' : 'slide'} onRequestClose={onClose} supportedOrientations={['portrait', 'portrait-upside-down', 'landscape']}>
      <View {...drags} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', paddingLeft: left, paddingRight: right }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close" style={{ flex: 1 }} onPress={onClose} />
      <View ref={box} style={{ marginBottom: lift, width: '100%', maxWidth: max, alignSelf: 'center', maxHeight: Math.max(240, (height - lift) * 0.88), backgroundColor: c.card, borderTopWidth: 4, borderTopColor: brand.red }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingHorizontal: space.l, paddingTop: space.m }}>
          <View style={{ flex: 1 }}><H2>{title}</H2></View>
          <View style={{ minWidth: 88 }}><Button title="Close" kind="quiet" onPress={onClose} /></View>
        </View>
        <ScrollView style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.l, gap: space.m, paddingBottom: space.l + (lift ? 0 : insets.bottom) }}>{children}</ScrollView>
      </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  btn: { minHeight: HIT + 4, paddingHorizontal: space.l, paddingVertical: space.m, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: type.label, fontFamily: font.sub, textAlign: 'center', textTransform: 'uppercase', letterSpacing: 1.2 },
  label: { fontSize: type.small, fontFamily: font.sub, textTransform: 'uppercase', letterSpacing: 1.2 },
  input: { minHeight: HIT, fontSize: type.input, fontFamily: font.body, paddingHorizontal: space.m, paddingVertical: space.s, borderWidth: 1 },
  card: { borderWidth: 1, padding: space.l, gap: space.s },
  badge: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: 99, paddingHorizontal: space.s + 2, paddingVertical: 2 },
  chip: { minHeight: HIT, paddingHorizontal: space.m, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.m, minHeight: HIT, borderBottomWidth: 1 },
  thumb: { width: 52, height: 52 }
});
