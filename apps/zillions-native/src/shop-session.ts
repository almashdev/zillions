import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { SITE } from './session';
import { createShopApi, type Money } from './shop-api';
import { makeAttester } from './attest';
import { createCart } from './cart';

// The shop client and the cart, one of each for the whole app. Nothing here holds a secret: every shop call is public.
const extra = (Constants.expoConfig?.extra ?? {}) as { apiBase?: string; build?: number };
const plain = createShopApi(extra.apiBase ?? `${SITE}/api/m/v1`, extra.build ?? 1);
// the Careers form proves it comes from this app on a real device (kit attest); the challenge calls use the plain client
export const shop = createShopApi(extra.apiBase ?? `${SITE}/api/m/v1`, extra.build ?? 1, fetch as never, makeAttester(plain));
export const cart = createCart({ get: () => AsyncStorage.getItem('zillions-cart'), set: (v) => AsyncStorage.setItem('zillions-cart', v) });
void cart.load();

export const useCartItems = () => useSyncExternalStore(cart.subscribe, cart.get);
/** A path or address of the site as a full address (files and proofs are served by the site). */
export const siteFile = (u: string | null | undefined) => (u ? (u.startsWith('/') ? `${SITE}${u}` : u) : null);
export const cad = (cents: Money) => new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' }).format((cents || 0) / 100);
export const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-CA', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : '');

type Answer<T> = { ok: true; data: T } | { ok: false; error: string; code: string };
/** Load something once and again on demand: data, the failure in words, and whether it is still loading. */
export function useLoad<T>(fn: () => Promise<Answer<T>>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [err, setErr] = useState<{ text: string; code: string } | null>(null);
  const [busy, setBusy] = useState(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(async () => { setBusy(true); const r = await fn(); if (r.ok) { setData(r.data); setErr(null); } else setErr({ text: r.error, code: r.code }); setBusy(false); }, deps);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  return { data, err, busy, reload: load, set: setData };
}

/** A file the site serves (an invoice, a proof, a signed copy): opened in the phone's own viewer, not as a page. */
export function openFile(path: string) { const u = siteFile(path); if (u) void Linking.openURL(u); }
