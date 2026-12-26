import { useCallback, useEffect, useState } from 'react';
import { Linking } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { createStaffApi } from './api';
import { API, BUILD, net, SITE } from './net-session';
import { platform, unlock } from './session';
import { onStaff, setStaffMe, setStaffPaused, staffMe, staffPaused } from './staff-state';
import { fileAddress, fileNameFrom, type DLink, type StaffMe } from './desk';

// The staff token lives in the Keychain or Keystore only, apart from the customer token, readable only while the phone
// is unlocked. Staff sign in on the site (the hub, two steps) in the phone's browser; /staff/app-link then opens this app
// with a one-time code, and the app trades it here. No web view.
const KEY = 'zillions.staff.token';
const opts: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
let cached: string | null | undefined;
export async function getStaffToken(): Promise<string | null> { if (cached === undefined) cached = await SecureStore.getItemAsync(KEY, opts); return cached; }
export async function setStaffToken(t: string | null): Promise<void> { if (cached && cached !== t) net.clear(); cached = t; if (t) await SecureStore.setItemAsync(KEY, t, opts); else await SecureStore.deleteItemAsync(KEY, opts); }

export const staffApi = createStaffApi(API, BUILD, getStaffToken, async (url, init) => {
  const r = await net.fetch(url, init);
  if (r.status === 401 && cached && init.headers.authorization === `Bearer ${cached}`) { await setStaffToken(null); setStaffPaused(false); setStaffMe(null); }
  return r;
});

/** Download a file a staff page links to, then open the phone's share sheet (save, print, send). The staff token goes as the bearer header, never in the address.
 *  Returns an error sentence or null. */
export async function openStaffFile(l: Pick<DLink, 'file' | 'query' | 'label'>): Promise<string | null> {
  const token = await getStaffToken();
  if (!l.file || !token) return 'Sign in again to open this file.';
  const tmp = `${FileSystem.cacheDirectory}download-${Date.now()}`;
  try {
    const r = await FileSystem.downloadAsync(`${API}${fileAddress(l.file, l.query)}`, tmp, { headers: { authorization: `Bearer ${token}`, 'x-zillions-build': String(BUILD) } });
    if (r.status !== 200) {
      const body = await FileSystem.readAsStringAsync(tmp).catch(() => '');
      await FileSystem.deleteAsync(tmp, { idempotent: true }).catch(() => {});
      try { const j = JSON.parse(body) as { error?: unknown }; if (typeof j.error === 'string') return j.error; } catch { /* not JSON */ }
      return r.status === 404 ? 'This file was not found.' : 'This file could not be opened. Try again.';
    }
    const dest = `${FileSystem.cacheDirectory}${fileNameFrom(r.headers, l.label)}`;
    await FileSystem.deleteAsync(dest, { idempotent: true }).catch(() => {});
    await FileSystem.moveAsync({ from: tmp, to: dest });
    if (!(await Sharing.isAvailableAsync())) return 'This phone cannot open files from here.';
    await Sharing.shareAsync(dest, { dialogTitle: l.label });
    return null;
  } catch { await FileSystem.deleteAsync(tmp, { idempotent: true }).catch(() => {}); return 'No connection. Check your signal and try again.'; }
}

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

/** The signed-in staff member (null while loading or signed out), and whether the stored token has been read yet. `late`: signed in, but who it is
 *  did not load (no signal, a busy server, the phone's lock was not opened): the way on is to try again, not to sign in again. */
export function useStaffState(): { me: StaffMe | null; ready: boolean; paused: boolean; late: boolean; again: () => Promise<void> } {
  const [me, set] = useState<StaffMe | null>(staffMe());
  const [paused, setPaused] = useState(staffPaused());
  const [ready, setReady] = useState(false);
  const [late, setLate] = useState(false);
  const again = useCallback(async () => { const who = await loadStaff().catch(() => null); setLate(!who && !staffPaused() && !!(await getStaffToken().catch(() => null))); setReady(true); }, []);
  useEffect(() => { const off = onStaff((m) => { set(m); setPaused(staffPaused()); }); void again(); return off; }, [again]);
  return { me, ready, paused, late, again };
}
export const useStaff = (): StaffMe | null => useStaffState().me;
