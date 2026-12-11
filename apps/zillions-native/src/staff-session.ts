import { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';
import { createStaffApi } from './api';
import { platform, SITE, unlock } from './session';
import { onStaff, setStaffMe, setStaffPaused, staffMe, staffPaused } from './staff-state';
import type { StaffMe } from './desk';

// The staff token lives in the Keychain or Keystore only, apart from the customer token, readable only while the phone
// is unlocked. Staff sign in on the site (the hub, two steps) in the phone's browser; /staff/app-link then opens this app
// with a one-time code, and the app trades it here. No web view.
const KEY = 'zillions.staff.token';
const opts: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
let cached: string | null | undefined;
export async function getStaffToken(): Promise<string | null> { if (cached === undefined) cached = await SecureStore.getItemAsync(KEY, opts); return cached; }
async function setStaffToken(t: string | null): Promise<void> { cached = t; if (t) await SecureStore.setItemAsync(KEY, t, opts); else await SecureStore.deleteItemAsync(KEY, opts); }

const extra = (Constants.expoConfig?.extra ?? {}) as { apiBase?: string; build?: number };
export const staffApi = createStaffApi(extra.apiBase ?? `${SITE}/api/m/v1`, extra.build ?? 1, getStaffToken);

/** Start sign-in: the phone's browser opens the site's staff sign-in, which comes back to the app with a code. */
export const startStaffSignIn = () => Linking.openURL(`${SITE}/staff/app-link`);

/** Read who the stored token belongs to (at start, and after a trade). A refused token is dropped. */
export async function loadStaff(): Promise<StaffMe | null> {
  if (!(await getStaffToken())) { setStaffMe(null); return null; }
  if (!staffMe() && !(await unlock())) return null;
  const r = await staffApi.me();
  if (r.ok) { setStaffPaused(false); setStaffMe(r.data); return r.data; }
  if (r.code === 'suspended') { setStaffMe(null); setStaffPaused(true); return null; }
  if (r.code === 'auth') { await setStaffToken(null); setStaffMe(null); setStaffPaused(false); }
  return staffMe();
}

/** Trade the one-time code from the app-return link for the app's own token. */
export async function finishStaffSignIn(code: string, device: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const r = await staffApi.trade(code, platform, device);
  if (!r.ok) return r;
  await setStaffToken(r.data.token);
  const me = await loadStaff();
  return me ? { ok: true } : { ok: false, error: 'Sign-in worked but your details did not load. Try again.' };
}

export async function staffSignOut(): Promise<void> {
  await staffApi.signOut().catch(() => {});
  await setStaffToken(null);
  setStaffPaused(false);
  setStaffMe(null);
}

/** The signed-in staff member (null while loading or signed out), and whether the stored token has been read yet. */
export function useStaffState(): { me: StaffMe | null; ready: boolean; paused: boolean } {
  const [me, set] = useState<StaffMe | null>(staffMe());
  const [paused, setPaused] = useState(staffPaused());
  const [ready, setReady] = useState(false);
  useEffect(() => { const off = onStaff((m) => { set(m); setPaused(staffPaused()); }); void loadStaff().finally(() => setReady(true)); return off; }, []);
  return { me, ready, paused };
}
export const useStaff = (): StaffMe | null => useStaffState().me;
