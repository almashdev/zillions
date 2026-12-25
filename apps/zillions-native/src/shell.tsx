// The frame around every screen: the site's black header with the logo, the portal switcher for people with more than one
// portal, the tabs, the "no connection" bar and the lock. It stays clear of the notch and the home bar on every phone,
// tablet, split view and folding screen.
import { useEffect, useState } from 'react';
import { AppState, Image, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenGuard } from '@almash/kit/native-app/problem';
import logo from '../assets/logo-white.png';
import { brand, font, HIT, space, type } from './theme';
import { useFrame } from './frame';
import { clockSide } from './frame-size';
import { Button, Pressy, useTheme } from './ui';
import { net, useNet } from './net-session';
import { ShownContext, useGo } from './nav';
import { Routed } from './Routed';
import { TabIcon } from './tab-icon';
import type { Portal, PortalTab } from './slices/types';

export function TopBar({ onBack, pieces = 0 }: { onBack?: () => void; pieces?: number }) {
  const go = useGo(); const i = useSafeAreaInsets();
  return (
    <View style={{ backgroundColor: brand.black, paddingTop: i.top, paddingLeft: i.left + space.s, paddingRight: i.right + space.s }}>
      <View style={{ height: 56, flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ width: 88 }}>
          {onBack ? <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} style={{ minHeight: HIT, minWidth: HIT, paddingHorizontal: space.s, flexDirection: 'row', alignItems: 'center', gap: 6 }}><Text accessible={false} maxFontSizeMultiplier={1.2} style={{ color: brand.white, fontSize: 26, lineHeight: 30 }}>‹</Text><Text maxFontSizeMultiplier={1.2} style={{ color: brand.white, fontFamily: font.sub, fontSize: type.body }}>Back</Text></Pressable> : null}
        </View>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Zillions, home" onPress={() => go('/')} style={{ minHeight: HIT, justifyContent: 'center' }}>
            <Image source={logo} style={{ width: 120, height: 34 }} resizeMode="contain" />
          </Pressable>
        </View>
        <View style={{ width: 88, alignItems: 'flex-end' }}>
          {pieces > 0 ? <Pressable accessibilityRole="button" accessibilityLabel={`Cart, ${pieces} pieces`} onPress={() => go('/cart')} style={{ minHeight: HIT, minWidth: HIT, paddingHorizontal: space.s, alignItems: 'center', justifyContent: 'center' }}><Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ color: brand.white, fontFamily: font.sub, fontSize: type.body }}>Cart {pieces > 999 ? '999+' : pieces}</Text></Pressable> : null}
        </View>
      </View>
    </View>
  );
}

/** The strip where an iPhone Duo draws its clock and battery is black like the header: they are white, and a page under them is not. */
export function ClockStrip() {
  const { left, right } = useSafeAreaInsets(); const side = clockSide(left, right);
  return side ? <View pointerEvents="none" accessible={false} style={{ position: 'absolute', top: 0, bottom: 0, [side]: 0, width: Math.max(left, right), backgroundColor: brand.black }} /> : null;
}

/** Shown while the site cannot be reached. It keeps asking quietly, and every screen on show loads again when it answers. */
export function OfflineBar() {
  const { c } = useTheme(); const { left, right } = useFrame(); const s = useNet(); const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (s.online) return;
    const t = setInterval(() => { if (AppState.currentState !== 'background') void net.ping(); }, 10_000);
    return () => clearInterval(t);
  }, [s.online]);
  if (s.online) return null;
  const from = s.from ? new Date(s.from).toLocaleString('en-CA', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : null;
  return (
    <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, backgroundColor: c.surface, borderBottomWidth: 1, borderBottomColor: c.line, paddingLeft: left + space.l, paddingRight: right + space.l, minHeight: HIT }}>
      <Text style={{ flex: 1, color: c.text, fontFamily: font.body, fontSize: type.small, lineHeight: 20, paddingVertical: space.s }}>{from ? `No connection. Showing what loaded on ${from}.` : 'No connection. Check your signal.'}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Try again" accessibilityState={{ busy }} disabled={busy} onPress={async () => { setBusy(true); await net.ping(); setBusy(false); }} style={{ minHeight: HIT, justifyContent: 'center' }}>
        <Text style={{ color: c.accentInk, fontFamily: font.sub, fontSize: type.small, textTransform: 'uppercase' }}>{busy ? 'Trying' : 'Try again'}</Text>
      </Pressable>
    </View>
  );
}

function Switcher({ portals, on, pick }: { portals: Portal[]; on: string; pick: (id: string) => void }) {
  const { left, right } = useFrame();
  return (
    <View style={{ backgroundColor: brand.black, borderTopWidth: 1, borderTopColor: brand.whiteHair, paddingLeft: left, paddingRight: right }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: space.s }}>
        {portals.map((p) => (
          <Pressable key={p.id} accessibilityRole="tab" accessibilityLabel={p.label} accessibilityState={{ selected: p.id === on }} onPress={() => pick(p.id)} style={{ minHeight: HIT, paddingHorizontal: space.m, justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: p.id === on ? brand.redOnDark : 'transparent' }}>
            <Text style={{ color: brand.white, opacity: p.id === on ? 1 : 0.75, fontFamily: font.sub, fontSize: type.label, letterSpacing: 0.8, textTransform: 'uppercase' }}>{p.label}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

/** The height of the bottom tabs. */
export const TAB_BAR = HIT + 8;
const draw = (t: PortalTab) => ('address' in t ? <Routed address={t.address} /> : t.render());

/** The portals this person has, one on show with its tabs. A tab stays alive once opened, so a half-typed form is still there. */
export function Shell({ portals, at, setAt, pieces, shown }: { portals: Portal[]; at: { portal: string; tab: string }; setAt: (x: { portal: string; tab: string }) => void; pieces: number; shown: boolean }) {
  const { c } = useTheme(); const i = useSafeAreaInsets();
  const portal = portals.find((p) => p.id === at.portal) ?? portals[0]!;
  const tab = portal.tabs.find((t) => t.id === at.tab) ?? portal.tabs[0]!;
  const [open, setOpen] = useState<string[]>([]);
  const id = `${portal.id}/${tab.id}`;
  useEffect(() => { setOpen((x) => (x.includes(id) ? x : [...x.filter((k) => k.startsWith(`${portal.id}/`)), id])); }, [id, portal.id]);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TopBar pieces={portal.role === 'public' ? 0 : pieces} />
      {portals.length > 1 ? <Switcher portals={portals} on={portal.id} pick={(p) => setAt({ portal: p, tab: '' })} /> : null}
      <OfflineBar />
      <View style={{ flex: 1, paddingLeft: i.left, paddingRight: i.right }}>
        {portal.tabs.filter((t) => t.id === tab.id || open.includes(`${portal.id}/${t.id}`)).map((t) => (
          <View key={`${portal.id}/${t.id}`} style={{ flex: 1, display: t.id === tab.id ? 'flex' : 'none' }}>
            <ShownContext.Provider value={shown && t.id === tab.id}><ScreenGuard>{draw(t)}</ScreenGuard></ShownContext.Provider>
          </View>
        ))}
      </View>
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', justifyContent: 'center', borderTopWidth: 1, borderColor: c.line, backgroundColor: c.card, paddingBottom: i.bottom, paddingLeft: i.left, paddingRight: i.right }}>
        {portal.tabs.map((t) => {
          const on = t.id === tab.id; const n = t.id === 'cart' && pieces > 0 ? pieces : 0;
          return (
            <Pressy key={t.id} role="tab" label={n ? `${t.label}, ${n} pieces` : t.label} onPress={() => setAt({ portal: portal.id, tab: t.id })} style={{ flex: 1, maxWidth: 180 }}>
              <View accessibilityState={{ selected: on }} style={{ minHeight: TAB_BAR, alignItems: 'center', justifyContent: 'center', gap: 2, borderTopWidth: 3, borderTopColor: on ? brand.red : 'transparent', paddingBottom: 3 }}>
                <TabIcon id={t.id} color={on ? c.accentInk : c.text2} />
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={portal.tabs.length > 4 ? 1 : 1.2} style={{ color: on ? c.accentInk : c.text2, fontFamily: font.sub, fontSize: type.label, letterSpacing: 0.3 }}>{t.label}{n ? ` ${n > 999 ? '999+' : n}` : ''}</Text>
              </View>
            </Pressy>
          );
        })}
      </View>
    </View>
  );
}

/** A page of the brand with no navigation: starting, too old, locked. */
export function Cover({ title, body, action, onAction }: { title?: string; body?: string; action?: string; onAction?: () => void }) {
  const i = useSafeAreaInsets();
  return (
    <View accessibilityViewIsModal style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 10, backgroundColor: brand.black, alignItems: 'center', justifyContent: 'center', gap: space.l, paddingLeft: i.left + space.xl, paddingRight: i.right + space.xl, paddingTop: i.top, paddingBottom: i.bottom }}>
      <Image source={logo} accessibilityLabel="Zillions" style={{ width: 200, height: 56 }} resizeMode="contain" />
      {title ? <Text accessibilityRole="header" style={{ color: brand.white, fontFamily: font.display, fontSize: type.h1, lineHeight: 42, letterSpacing: 2, textAlign: 'center' }}>{title}</Text> : null}
      {body ? <Text style={{ color: brand.white, fontFamily: font.body, fontSize: type.body, lineHeight: 23, textAlign: 'center', maxWidth: 420 }}>{body}</Text> : null}
      {action && onAction ? <View style={{ width: '100%', maxWidth: 320 }}><Button title={action} onPress={onAction} /></View> : null}
    </View>
  );
}
