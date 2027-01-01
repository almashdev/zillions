import * as SecureStore from 'expo-secure-store';
import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';
import { createApi } from './api';
import { setSignedIn } from './auth-state';
import { API, BUILD, forget, net, SITE } from './net-session';

// The token lives in the Keychain or Keystore only (never AsyncStorage), readable only while the phone is unlocked.
const KEY = 'zillions.token';
const LOCK = 'zillions.biometric';
const opts: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
let cached: string | null | undefined;
export async function getToken(): Promise<string | null> { if (cached === undefined) cached = await SecureStore.getItemAsync(KEY, opts); return cached; }
export async function setToken(t: string | null): Promise<void> { const was = await getToken(); cached = t; if (was && was !== t) await forget(was); if (t) await SecureStore.setItemAsync(KEY, t, opts); else await SecureStore.deleteItemAsync(KEY, opts); }

export { SITE };
/** Requests with the customer's token: a refused token (signed out elsewhere, 30 days passed) is dropped, so the app shows the sign-in. */
let onMove: (() => void) | null = null;
/** A print shop moved a job: the card on the Lock Screen is read again (glance.ts). */
export const onJobMoved = (f: () => void) => { onMove = f; };
export const customerFetch: typeof net.fetch = async (url, init) => {
  const r = await net.fetch(url, init);
  if (r.status === 200 && init.method === 'POST' && /\/shop\/jobs\/[^/]+\/act$/.test(url)) onMove?.();
  if (r.status === 401 && cached && init.headers.authorization === `Bearer ${cached}`) { await setToken(null); setSignedIn(false); }
  return r;
};
export const api = createApi(API, BUILD, getToken, customerFetch);
export const platform: 'ios' | 'android' = Platform.OS === 'android' ? 'android' : 'ios';
/** A site path or address as a full address on zillions.ink (other sites are never opened from a notice). */
export const siteUrl = (u: string) => (u.startsWith('/') ? `${SITE}${u}` : u.startsWith(`${SITE}/`) ? u : SITE);

/** Face ID or fingerprint unlock, when the customer turned it on in Settings. */
export const biometricOn = async () => (await SecureStore.getItemAsync(LOCK)) === '1';
export async function setBiometric(on: boolean): Promise<boolean> {
  if (on) {
    const ok = (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
    if (!ok) return false;
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Turn on unlock for Zillions' });
    if (!r.success) return false;
  }
  await SecureStore.setItemAsync(LOCK, on ? '1' : '0');
  unlockedAt = on ? Date.now() : 0;
  return true;
}
/** Ask for the face, finger or passcode when the lock is on. One answer covers the next minute, so two parts of the app never ask twice. */
let unlockedAt = 0;
let asking: Promise<boolean> | null = null;
export async function unlock(): Promise<boolean> {
  if (!(await biometricOn()) || Date.now() - unlockedAt < 60_000) return true;
  asking ??= LocalAuthentication.authenticateAsync({ promptMessage: 'Unlock Zillions', fallbackLabel: 'Use passcode' }).then((r) => { if (r.success) unlockedAt = Date.now(); return r.success; }).finally(() => { asking = null; });
  return asking;
}
/** The app was away long enough to ask again. */
export const lockAgain = () => { unlockedAt = 0; };
/** The secret of this phone's live chat (screens/Chat.tsx). */
export const CHAT_KEY = 'zillions.chat';
/** Sign out here: the token, every kept page and the chat go, so the next person on this phone never reads it. */
export async function forgetCustomer(): Promise<void> { await setToken(null); await SecureStore.deleteItemAsync(CHAT_KEY).catch(() => undefined); setSignedIn(false); }
/** A sign-in link pasted by hand goes the same way as one that opened the app (App.tsx listens). */
let onLink: ((url: string) => Promise<void>) | null = null;
export const onSignInLink = (f: ((url: string) => Promise<void>) | null) => { onLink = f; };
export const openSignInLink = async (url: string): Promise<void> => { await onLink?.(url); };
