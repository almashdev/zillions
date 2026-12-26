import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform, View } from 'react-native';
import { createNavigationContainerRef, DarkTheme, DefaultTheme, NavigationContainer, StackActions, useIsFocused } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import * as QuickActions from 'expo-quick-actions';
import { getInitialNotification, getMessaging, onNotificationOpenedApp } from '@react-native-firebase/messaging';
import { useAlertTaps, useGlance, useQuickActions } from '@almash/kit/native-app/useGlance';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BebasNeue_400Regular } from '@expo-google-fonts/bebas-neue/400Regular';
import { BarlowCondensed_600SemiBold } from '@expo-google-fonts/barlow-condensed/600SemiBold';
import { Barlow_400Regular } from '@expo-google-fonts/barlow/400Regular';
import { Barlow_600SemiBold } from '@expo-google-fonts/barlow/600SemiBold';
import { UploadTray } from '@almash/kit/native-app/upload-parts';
import { BarFrame, BarProvider } from '@almash/kit/native-app/bar';
import { ScreenGuard } from '@almash/kit/native-app/problem';
import { linkToken } from './src/api';
import { ThemeProvider, useTheme } from './src/ui';
import { font } from './src/theme';
import { glance } from './src/glance';
import { QUICK } from './src/quick';
import { api, getToken, lockAgain, onSignInLink, platform, setToken, SITE, unlock } from './src/session';
import { followAlerts, showAlerts, watchAlertAddress } from './src/push';
import { useBar } from './src/bar';
import { PageTop } from './src/page-top';
import { clockSide } from './src/frame-size';
import { NavContext, ShownContext, useSignedIn } from './src/nav';
import { planNav, sitePath } from './src/nav-plan';
import { Routed } from './src/Routed';
import { PORTALS, TABS } from './src/registry';
import { isSignedIn, setSignedIn } from './src/auth-state';
import { isInvestor, onInvestor, setInvestorIn } from './src/investor-state';
import { getInvestorToken } from './src/portal-session';
import { useCartItems } from './src/shop-session';
import { loadStaff, useStaff } from './src/staff-session';
import { staffMe, staffRoles } from './src/staff-state';
import { signedIn as newSignIn, uploads, usePhone } from './src/uploads';
import { useTour } from './src/tour';
import { ClockStrip, Cover, OfflineBar, Shell, TAB_BAR } from './src/shell';
import { SignInProblem } from './src/screens/SignIn';

type Stack = { Main: undefined; Route: { address: string } };
const S = createNativeStackNavigator<Stack>();
const ref = createNavigationContainerRef<Stack>();
const STORE = Platform.OS === 'ios' ? 'https://apps.apple.com/search?term=Zillions' : 'market://details?id=ink.zillions.app';
const AWAY_MS = 60_000;   // away this long, the app asks for the face or finger again
const ROLES = 'zillions-roles';   // the last roles /me answered, so the portals are there without a signal

const canGoBack = () => ref.isReady() && ref.canGoBack();
const start = () => { if (ref.isReady()) ref.dispatch(StackActions.popToTop()); };
const deep = () => ref.isReady() && (ref.getRootState()?.routes.length ?? 0) > 2;   // more than one page is open over the tabs
const taps = { initial: () => getInitialNotification(getMessaging()), opened: (l: (m: { data?: Record<string, unknown> }) => void) => onNotificationOpenedApp(getMessaging(), l) };

function Main({ at, setAt, roles }: { at: { portal: string; tab: string }; setAt: (x: { portal: string; tab: string }) => void; roles: string[] }) {
  const pieces = useCartItems().reduce((a, i) => a + i.quantity, 0);
  return <><Shell portals={PORTALS.filter((p) => p.role === 'public' || roles.includes(p.role))} at={at} setAt={setAt} pieces={pieces} shown={useIsFocused()} /><ClockStrip /></>;
}
function RoutePage({ address }: { address: string }) {
  const i = useSafeAreaInsets(); const focused = useIsFocused();
  return (
    <BarFrame at={{ path: address }}><PageTop>
      <OfflineBar />
      <View style={{ flex: 1, paddingLeft: i.left, paddingRight: i.right, paddingBottom: Platform.OS === 'ios' ? 0 : i.bottom }}><ShownContext.Provider value={focused}><ScreenGuard><Routed address={address} /></ScreenGuard></ShownContext.Provider></View>
      <ClockStrip />
    </PageTop></BarFrame>
  );
}

function Root() {
  const { c, dark } = useTheme(); const inset = useSafeAreaInsets(), side = clockSide(inset.left, inset.right);   // an iPhone Duo's clock stands on our black strip
  const [fonts, fontError] = useFonts({ [font.display]: BebasNeue_400Regular, [font.sub]: BarlowCondensed_600SemiBold, [font.body]: Barlow_400Regular, [font.bodyBold]: Barlow_600SemiBold });
  const phone = usePhone();
  const [state, setState] = useState<'loading' | 'update' | 'ready'>('loading');
  const [locked, setLocked] = useState(false);
  const signedIn = useSignedIn(); const staff = useStaff();
  const [problem, setProblem] = useState<string | null>(null);
  const [mine, setMine] = useState<string[]>(['customer']);   // the roles /me answers (customer, shop)
  const [investor, setInvestor] = useState(false);
  const [at, setAt] = useState({ portal: 'shop', tab: 'home' });
  const roles = [...(signedIn ? mine : []), ...staffRoles(staff), ...(investor ? ['investor'] : [])], has = roles.join(',');
  const now = useRef({ mine, at }); now.current = { mine, at };
  const waiting = useRef<string | null>(null);   // an address that came before the screens were there

  /** Open an address: a native screen on the site's own address; mail, phone and other sites go to the phone. */
  const go = useCallback((address: string) => {
    const path = sitePath(address, SITE);
    if (path === null) { Linking.openURL(address).catch(() => {}); return; }
    if (!ref.isReady()) { waiting.current = path; return; }
    const a = now.current.at;
    const r = [...(isSignedIn() ? now.current.mine : []), ...staffRoles(staffMe()), ...(isInvestor() ? ['investor'] : [])];   // read now: a sign-in a moment ago counts
    const stack = (ref.getRootState()?.routes ?? []).map((x) => (x.name === 'Route' ? (x.params as { address: string }).address : Object.keys(TABS).find((k) => TABS[k]?.portal === a.portal && TABS[k]?.tab === (a.tab || PORTALS.find((p) => p.id === a.portal)?.tabs[0]?.id)) ?? ''));
    const plan = planNav(stack, path, TABS, PORTALS.filter((p) => p.role === 'public' || r.includes(p.role)).map((p) => p.id));
    if (plan.do === 'tab') { setAt({ portal: plan.portal, tab: plan.tab }); if (stack.length > 1) ref.dispatch(StackActions.popToTop()); }
    else if (plan.do === 'back') ref.dispatch(StackActions.pop(plan.steps));
    else if (plan.do === 'replace') ref.dispatch(stack.length > 1 ? StackActions.replace('Route', { address: path }) : StackActions.push('Route', { address: path }));
    else ref.dispatch(StackActions.push('Route', { address: path }));
  }, []);
  // a page of a portal opened before the site said that the person has that portal: once it did, the page is its tab
  useEffect(() => {
    const top = ref.isReady() ? ref.getCurrentRoute() : undefined, a = top?.name === 'Route' ? (top.params as { address: string }).address : null;
    const role = a ? PORTALS.find((p) => p.id === TABS[a]?.portal)?.role : undefined;
    if (a && role && has.split(',').includes(role)) go(a);
  }, [has, go]);
  const back = useCallback(() => { if (canGoBack()) ref.goBack(); }, []);
  const pieces = useCartItems().reduce((a, x) => a + x.quantity, 0);
  const bar = useBar(has, pieces, { go, back, start, canGoBack, deep });

  const check = useCallback(async () => {
    void api.meta().then((m) => { if (!m.ok && m.code === 'update_app') setState('update'); });
    if (await getToken()) {
      const kept = await AsyncStorage.getItem(ROLES).catch(() => null);
      if (kept) setMine(kept.split(','));
      setSignedIn(true);
      void api.me().then((me) => { if (!me.ok) return; const r = me.data.roles ?? ['customer']; setMine(r); void AsyncStorage.setItem(ROLES, r.join(',')).catch(() => {}); });
      void followAlerts();
    } else setSignedIn(false);
    setState((s) => (s === 'update' ? s : 'ready'));
  }, []);
  /** A link from an email, a text or an alert: a sign-in link is traded for the app's own token, everything else opens its screen. */
  const open = useCallback(async (url: string | null | undefined) => {
    if (!url) return;
    const t = linkToken(url);
    if (!t) { const p = sitePath(url.replace(/^zillions:\/\/\/?/, '/'), SITE); if (p && p !== '/') go(p); return; }
    const r = await api.verify(t, platform, Device.modelName ?? 'Phone');
    if (!r.ok) { setProblem(r.error); go('/account/login'); return; }
    await setToken(r.data.token); newSignIn('customer'); setProblem(null); await check(); go('/account/orders');
  }, [check, go]);
  const tryUnlock = useCallback(async () => { const ok = await unlock(); setLocked(!ok); if (ok) void loadStaff(); }, []);

  useTour(state === 'ready', check, go, setAt);
  useEffect(() => { if (state === 'ready') void followAlerts(); }, [state, signedIn, staff]);
  useEffect(() => onInvestor(setInvestor), []);
  const ready = state === 'ready';
  useGlance(glance, `${signedIn}|${staff?.id ?? ''}`, ready);
  useQuickActions(QuickActions, QUICK, [...(staff ? [staff.role] : []), ...(signedIn ? mine : [])], go, ready);
  useAlertTaps(Notifications, taps, open, ready);
  useEffect(() => { getInvestorToken().then((t) => setInvestorIn(!!t)); }, []);
  useEffect(() => {
    // an alert can start the app behind the Lock Screen (it renews the widget): asking for the face and reading the sign-in wait for the front
    const start = async () => { if (!(await unlock())) setLocked(true); await check(); await open(await Linking.getInitialURL()); };
    let begun = false;
    const begin = () => { if (begun) return; begun = true; front?.remove(); void start(); };
    const front = AppState.currentState === 'background' ? AppState.addEventListener('change', (a) => { if (a === 'active') begin(); }) : null;
    if (AppState.currentState !== 'background') begin();   // read once more: it can come to the front before the listener is there
    const sub = Linking.addEventListener('url', ({ url }) => { void open(url); });
    onSignInLink(open);
    const stop = showAlerts(), unwatch = watchAlertAddress();
    return () => { front?.remove(); sub.remove(); stop(); unwatch(); onSignInLink(null); };
  }, [check, open]);
  // away for a while: ask for the face or finger again. The Face ID box itself is a short trip away and never counts.
  useEffect(() => {
    let left = 0;
    const s = AppState.addEventListener('change', (a) => {
      if (a === 'background') left = Date.now();
      else if (a === 'active' && left && Date.now() - left > AWAY_MS) { left = 0; lockAgain(); void tryUnlock(); }
      else if (a === 'active') left = 0;
    });
    return () => s.remove();
  }, [tryUnlock]);

  if (state === 'update') return <Cover title="Update Zillions" body="This version of the app is too old. The update takes a minute." action="Open the store" onAction={() => { Linking.openURL(STORE).catch(() => {}); }} />;
  if (state === 'loading' || (!fonts && !fontError)) return <Cover />;
  const base = dark ? DarkTheme : DefaultTheme;
  return (
    <NavContext.Provider value={{ go, back }}>
      <SignInProblem.Provider value={problem}>
        <BarProvider bar={bar}><NavigationContainer ref={ref} onReady={() => { const a = waiting.current; waiting.current = null; if (a) go(a); }} theme={{ ...base, colors: { ...base.colors, primary: c.accent, background: c.bg, card: c.card, text: c.text, border: c.line } }}>
          <S.Navigator screenOptions={{ headerShown: false, statusBarStyle: 'light' }} screenLayout={({ children }) => <ScreenGuard>{children}</ScreenGuard>}>
            <S.Screen name="Main">{() => <Main at={at} setAt={setAt} roles={roles} />}</S.Screen>
            <S.Screen name="Route" options={{ statusBarStyle: dark || side || locked ? 'light' : 'dark' }}>{({ route }) => <RoutePage address={route.params.address} />}</S.Screen>
          </S.Navigator>
        </NavigationContainer></BarProvider>
        <UploadTray box={uploads} user={phone} open={go} bottom={TAB_BAR} />
        {locked ? <Cover title="Zillions is locked" action="Unlock" onAction={tryUnlock} /> : null}
      </SignInProblem.Provider>
    </NavContext.Provider>
  );
}

export default function App() {
  return <SafeAreaProvider><ThemeProvider><StatusBar style="light" /><ScreenGuard><Root /></ScreenGuard></ThemeProvider></SafeAreaProvider>;
}
