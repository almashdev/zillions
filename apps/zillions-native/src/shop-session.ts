import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API, BUILD, net, SITE, useBack } from './net-session';
import { createShopApi, type Money } from './shop-api';
import { makeAttester } from './attest';
import { createCart } from './cart';
import { getToken } from './session';
import { useOnShow } from './nav';
import { same } from './same';

// The shop client and the cart, one of each for the whole app. Nothing here holds a secret: every shop call is public, and checkout also says who is signed in.
const plain = createShopApi(API, BUILD, net.fetch);
// the Careers form proves it comes from this app on a real device (kit attest); the challenge calls use the plain client
export const shop = createShopApi(API, BUILD, net.fetch, makeAttester(plain), getToken);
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
  const turn = useRef(0);   // a slow answer never replaces a newer one
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(async () => { setBusy(true); const n = ++turn.current; const r = await fn(); if (n !== turn.current) return; if (r.ok) { setData((was) => same(was, r.data)); setErr(null); } else setErr({ text: r.error, code: r.code }); setBusy(false); }, deps);
  useBack(load); useOnShow(load);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  return { data, err, busy, reload: load, set: setData };
}

