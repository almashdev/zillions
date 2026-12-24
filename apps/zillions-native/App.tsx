import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Text, View } from 'react-native';
import { createNavigationContainerRef, DarkTheme, DefaultTheme, NavigationContainer, type LinkingOptions } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Device from 'expo-device';
import * as ExpoLinking from 'expo-linking';
import { PortalShell, type Portal } from '@almash/kit/native-app/PortalShell';
import { ScreenGuard } from '@almash/kit/native-app/problem';
import { linkToken } from './src/api';
import { ThemeProvider, useTheme, Screen, H1, Button, P, Skeleton } from './src/ui';
import { api, getToken, platform, setToken, SITE, unlock } from './src/session';
import { refreshAlerts } from './src/push';
import { NavContext } from './src/nav';
import { Routed } from './src/Routed';
import { PORTALS } from './src/registry';
import { onAuth, setSignedIn } from './src/auth-state';
import { onInvestor, setInvestorIn } from './src/investor-state';
import { getInvestorToken } from './src/portal-session';
import { SignIn } from './src/screens/SignIn';
import { useStaff } from './src/staff-session';
import { staffRoles } from './src/staff-state';

type Stack = { Main: undefined; Route: { address: string } };
const S = createNativeStackNavigator<Stack>();
const ref = createNavigationContainerRef<Stack>();

/** Open an address: a native screen on the site's own address; mail, phone and other sites go to the phone. */
function go(address: string) {
  if (/^(mailto:|tel:)/i.test(address) || (/^https?:\/\//i.test(address) && !address.startsWith(SITE))) { Linking.openURL(address).catch(() => {}); return; }
  if (ref.isReady()) ref.navigate('Route', { address });
}

// Links from emails and texts (universal links and app links on zillions.ink) open the matching native screen.
const linking: LinkingOptions<Stack> = {
  prefixes: [SITE, 'zillions://', ExpoLinking.createURL('/')],
  getStateFromPath: (path) => (path === '/' || path === '' ? { routes: [{ name: 'Main' }] } : { routes: [{ name: 'Main' }, { name: 'Route', params: { address: path.startsWith('/') ? path : `/${path}` } }] })
};

// staff have their own sign-in (the site's hub, two steps) and their own token; the customer sign-in carries the way in
function SignedOutAccount() {
  return <View style={{ flex: 1 }}><SignIn problem={null} /><View style={{ padding: 16 }}><Button kind="quiet" title="Staff sign in" onPress={() => go('/staff')} /></View></View>;
}

function Main({ signedIn, roles }: { signedIn: boolean; roles: string[] }) {
  const portals: Portal[] = PORTALS.map((p) => (p.role === 'customer' && !signedIn ? { ...p, tabs: [{ id: 'in', label: 'Sign in', render: () => <SignedOutAccount /> }] } : p));
  const staff = useStaff();
  return <PortalShell portals={portals} roles={[...roles, ...staffRoles(staff)]} />;
}

function Root() {
  const { c, dark } = useTheme();
  const [state, setState] = useState<'loading' | 'update' | 'locked' | 'ready'>('loading');
  const [signedIn, setIn] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [mine, setMine] = useState<string[]>([]);   // the roles /me answers (customer, shop)
  const [investor, setInvestor] = useState(false);
  const stopRefresh = useRef<(() => void) | null>(null);
  const check = useCallback(async () => {
    const m = await api.meta();
    if (!m.ok && m.code === 'update_app') return setState('update');
    if (!(await getToken())) { setSignedIn(false); return setState('ready'); }
    if (!(await unlock())) return setState('locked');
    const me = await api.me();
    if (!me.ok && me.code === 'auth') { await setToken(null); setSignedIn(false); return setState('ready'); }
    setMine(me.ok ? (me.data.roles ?? ['customer']) : ['customer']);
    setSignedIn(true); setState('ready');
    refreshAlerts().then((stop) => { stopRefresh.current?.(); stopRefresh.current = stop; }).catch(() => {});
  }, []);
  // a sign-in link opened on this phone: trade its one-time token for the app's own, then carry on signed in
  const signInBy = useCallback(async (url: string | null) => {
    const t = linkToken(url);
    if (!t) return false;
    const r = await api.verify(t, platform, Device.modelName ?? 'Phone');
    if (!r.ok) { setProblem(r.error); return true; }
    await setToken(r.data.token); setProblem(null); await check(); return true;
  }, [check]);
  useEffect(() => onAuth(setIn), []);
  useEffect(() => onInvestor(setInvestor), []);
  useEffect(() => { getInvestorToken().then((t) => setInvestorIn(!!t)); }, []);
  useEffect(() => {
    Linking.getInitialURL().then(async (u) => { if (!(await signInBy(u))) await check(); });
    const sub = Linking.addEventListener('url', ({ url }) => { void signInBy(url); });
    return () => { sub.remove(); stopRefresh.current?.(); };
  }, [check, signInBy]);
  // coming back to the app asks for Face ID or fingerprint again, when it is on
  useEffect(() => {
    if (state !== 'ready' || !signedIn) return;
    const s = AppState.addEventListener('change', (a) => { if (a === 'active') unlock().then((ok) => { if (!ok) setState('locked'); }); });
    return () => s.remove();
  }, [state, signedIn]);
  if (state === 'loading') return <Screen><Skeleton rows={4} /></Screen>;
  if (state === 'update') return <Screen><H1>Update Zillions</H1><P quiet>This version of the app is too old. The update takes a minute.</P><Button title="Open the store" onPress={() => ExpoLinking.openURL(`${SITE}/app`)} /></Screen>;
  if (state === 'locked') return <Screen><H1>Zillions is locked</H1><Button title="Unlock" onPress={check} /></Screen>;
  const base = dark ? DarkTheme : DefaultTheme;
  return (
    <NavContext.Provider value={{ go }}>
      {problem ? <Screen><Text style={{ color: c.bad }}>{problem}</Text></Screen> : null}
      <NavigationContainer ref={ref} linking={linking} theme={{ ...base, colors: { ...base.colors, primary: c.ink, background: c.bg, card: c.card, text: c.text, border: c.line } }}>
        <S.Navigator screenLayout={({ children }) => <ScreenGuard>{children}</ScreenGuard>}>
          <S.Screen name="Main" options={{ headerShown: false }}>{() => <Main signedIn={signedIn} roles={[...(signedIn ? mine : []), ...(investor ? ['investor'] : [])]} />}</S.Screen>
          <S.Screen name="Route" options={{ title: '', headerBackTitle: 'Back' }}>{({ route }) => <Routed address={route.params.address} />}</S.Screen>
        </S.Navigator>
      </NavigationContainer>
    </NavContext.Provider>
  );
}

export default function App() {
  return <SafeAreaProvider><ThemeProvider><StatusBar style="auto" /><ScreenGuard><Root /></ScreenGuard></ThemeProvider></SafeAreaProvider>;
}
