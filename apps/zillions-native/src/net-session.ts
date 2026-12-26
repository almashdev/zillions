import { useEffect, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { startSaved, sealedDisk } from '@almash/kit/native-app/saved-files';
import { forPhone, KEEP } from './kept';
import { createNet } from './net';
import { useLatest } from './ui';

// One connection for every client of the app (src/net.ts), with the kit's sealed copies behind it (src/kept.ts).
const extra = (Constants.expoConfig?.extra ?? {}) as { apiBase?: string; site?: string; build?: number };
export const SITE = extra.site ?? 'https://zillions.ink';
export const API = extra.apiBase ?? `${SITE}/api/m/v1`;
export const BUILD = extra.build ?? 1;
const files = sealedDisk();
const saved = startSaved({ base: API, keep: KEEP, version: Constants.expoConfig?.version ?? '0', disk: { ...files, set: (n, text) => files.set(n, forPhone(text)) } });
export const net = createNet(API, saved.wrap((u: string, i: unknown) => fetch(u, i as RequestInit)));
// a slow answer came after its copy was shown: the screens on show read it now
saved.onBack(() => { void net.ping(); });
/** This person signs out or is refused: what was kept for them goes. */
export async function forget(token: string): Promise<void> { net.clear(); await saved.forget(token); }
// the copies of app 1.1.0 and older were not sealed: they go
void AsyncStorage.getAllKeys().then((k) => AsyncStorage.multiRemove(k.filter((x) => x.startsWith('zillions-net')))).catch(() => undefined);
export const useNet = () => useSyncExternalStore(net.subscribe, net.get);
/** Load again when the connection comes back. */
export function useBack(load: () => unknown) { const fn = useLatest(load); useEffect(() => net.onBack(() => { void fn(); }), [fn]); }
