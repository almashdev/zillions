import { useEffect } from 'react';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { cart } from './shop-session';
import { SITE, setToken } from './session';
import { setInvestorToken } from './portal-session';
import { setInvestorIn } from './investor-state';
import { loadStaff, setStaffToken } from './staff-session';

// A Simulator or emulator test build only (app.config.js with ZIL_TEST_SITE): the test server on the same machine names the
// made-up person and the page to show, so a walk through every page needs no taps. A store build has no `tour` and never asks.
export const TOUR = Constants.expoConfig?.extra?.tour === true && Platform.OS !== 'web';
type Stop = { n: number; path?: string; tab?: { portal: string; tab: string }; tokens?: { customer?: string; staff?: string; investor?: string; cart?: string } };

export function useTour(ready: boolean, check: () => Promise<void>, go: (path: string) => void, setAt: (x: { portal: string; tab: string }) => void) {
  useEffect(() => {
    if (!TOUR || !ready) return;
    let on = true, last = 0, who = '';
    const step = async () => {
      const t = (await (await fetch(`${SITE}/tour`)).json()) as Stop;
      if (!t.n || t.n === last) return;
      last = t.n;
      const p = JSON.stringify(t.tokens ?? {});
      if (p !== who) {
        who = p;
        await setToken(t.tokens?.customer ?? null); await setStaffToken(t.tokens?.staff ?? null); await setInvestorToken(t.tokens?.investor ?? null);
        await AsyncStorage.setItem('zillions-cart', t.tokens?.cart ?? ''); await cart.load();
        setInvestorIn(!!t.tokens?.investor); await check(); await loadStaff();
      }
      go('/');
      if (t.tab) setAt(t.tab); else if (t.path && t.path !== '/') go(t.path);
      await fetch(`${SITE}/tour/seen`, { method: 'POST', body: JSON.stringify({ n: t.n }) });
    };
    const loop = async () => { while (on) { await step().catch(() => {}); await new Promise((r) => setTimeout(r, 400)); } };
    void loop();
    return () => { on = false; };
  }, [ready, check, go, setAt]);
}
