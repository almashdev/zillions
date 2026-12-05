import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { NavigationContainer, DefaultTheme, DarkTheme, type LinkingOptions, type NavigatorScreenParams } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Device from 'expo-device';
import * as Linking from 'expo-linking';
import { linkToken } from './src/api';
import { ThemeProvider, useTheme, Screen, H1, Button, P, Skeleton } from './src/ui';
import { isDark } from './src/theme';
import { api, getToken, platform, setToken, SITE, unlock } from './src/session';
import { refreshAlerts } from './src/push';
import { SignIn } from './src/screens/SignIn';
import { Orders } from './src/screens/Orders';
import { Order } from './src/screens/Order';
import { Updates } from './src/screens/Updates';
import { Rewards } from './src/screens/Rewards';
import { Settings } from './src/screens/Settings';

type TabList = { Orders: undefined; Updates: undefined; Rewards: undefined; Settings: undefined };
type Stack = { Tabs: NavigatorScreenParams<TabList> | undefined; Order: { number: string } };
const S = createNativeStackNavigator<Stack>();
const T = createBottomTabNavigator<TabList>();
// Links from emails and texts (universal links and app links on zillions.ink) open the matching screen.
const linking: LinkingOptions<Stack> = { prefixes: [SITE, 'zillions://', Linking.createURL('/')], config: { screens: { Order: 'account/orders/:number', Tabs: { screens: { Orders: 'account/orders', Updates: 'account/updates', Rewards: 'account/rewards', Settings: 'account/notifications' } } } } };

function Main({ signedOut }: { signedOut: () => void }) {
  const { c } = useTheme();
  const base = isDark(c) ? DarkTheme : DefaultTheme;
  return (
    <NavigationContainer linking={linking} theme={{ ...base, colors: { ...base.colors, primary: c.ink, background: c.bg, card: c.card, text: c.text, border: c.line } }}>
      <S.Navigator>
        <S.Screen name="Tabs" options={{ headerShown: false }}>{({ navigation }) => (
          <T.Navigator screenOptions={{ tabBarActiveTintColor: c.ink, tabBarLabelStyle: { fontSize: 12 } }}>
            <T.Screen name="Orders" options={{ title: 'Orders' }}>{() => <Orders open={(number) => navigation.navigate('Order', { number })} />}</T.Screen>
            <T.Screen name="Updates" options={{ title: 'Updates' }} component={Updates} />
            <T.Screen name="Rewards" options={{ title: 'Rewards' }} component={Rewards} />
            <T.Screen name="Settings" options={{ title: 'Settings' }}>{() => <Settings signedOut={signedOut} />}</T.Screen>
          </T.Navigator>
        )}</S.Screen>
        <S.Screen name="Order" options={{ title: 'Order' }}>{({ route }) => <Order number={route.params.number} />}</S.Screen>
      </S.Navigator>
    </NavigationContainer>
  );
}

function Root() {
  const [state, setState] = useState<'loading' | 'out' | 'locked' | 'in' | 'update'>('loading');
  const [problem, setProblem] = useState<string | null>(null);
  const stopRefresh = useRef<(() => void) | null>(null);
  const check = useCallback(async () => {
    const m = await api.meta();
    if (!m.ok && m.code === 'update_app') return setState('update');
    if (!(await getToken())) return setState('out');
    if (!(await unlock())) return setState('locked');
    const me = await api.me();
    if (!me.ok && me.code === 'auth') { await setToken(null); return setState('out'); }
    setState('in');
    refreshAlerts().then((stop) => { stopRefresh.current?.(); stopRefresh.current = stop; }).catch(() => {});
  }, []);
  // a sign-in link opened on this phone: trade its one-time token for the app's own, then carry on signed in
  const signInBy = useCallback(async (url: string | null) => {
    const t = linkToken(url);
    if (!t) return false;
    const r = await api.verify(t, platform, Device.modelName ?? 'Phone');
    if (!r.ok) { setProblem(r.error); setState('out'); return true; }
    await setToken(r.data.token); setProblem(null); await check(); return true;
  }, [check]);
  useEffect(() => {
    Linking.getInitialURL().then(async (u) => { if (!(await signInBy(u))) await check(); });
    const sub = Linking.addEventListener('url', ({ url }) => { void signInBy(url); });
    return () => { sub.remove(); stopRefresh.current?.(); };
  }, [check, signInBy]);
  // coming back to the app asks for Face ID or fingerprint again, when it is on
  useEffect(() => {
    if (state !== 'in') return;
    const s = AppState.addEventListener('change', (a) => { if (a === 'active') unlock().then((ok) => { if (!ok) setState('locked'); }); });
    return () => s.remove();
  }, [state]);
  if (state === 'loading') return <Screen><Skeleton rows={4} /></Screen>;
  if (state === 'update') return <Screen><H1>Update Zillions</H1><P quiet>This version of the app is too old. The update takes a minute.</P><Button title="Open the store" onPress={() => Linking.openURL(`${SITE}/app`)} /></Screen>;
  if (state === 'out') return <SignIn problem={problem} />;
  if (state === 'locked') return <Screen><H1>Zillions is locked</H1><Button title="Unlock" onPress={check} /></Screen>;
  return <Main signedOut={() => setState('out')} />;
}

export default function App() {
  return <SafeAreaProvider><ThemeProvider><StatusBar style="auto" /><Root /></ThemeProvider></SafeAreaProvider>;
}
