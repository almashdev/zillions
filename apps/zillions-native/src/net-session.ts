import { useEffect, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { createNet } from './net';
import { useLatest } from './ui';

// One connection for every client of the app (src/net.ts), with the phone's storage behind it.
const extra = (Constants.expoConfig?.extra ?? {}) as { apiBase?: string; site?: string; build?: number };
export const SITE = extra.site ?? 'https://zillions.ink';
export const API = extra.apiBase ?? `${SITE}/api/m/v1`;
export const BUILD = extra.build ?? 1;
export const net = createNet(API, (u, i) => fetch(u, i as RequestInit), { get: (k) => AsyncStorage.getItem(k), set: (k, v) => AsyncStorage.setItem(k, v), del: (k) => AsyncStorage.removeItem(k) });
export const useNet = () => useSyncExternalStore(net.subscribe, net.get);
/** Load again when the connection comes back. */
export function useBack(load: () => unknown) { const fn = useLatest(load); useEffect(() => net.onBack(() => { void fn(); }), [fn]); }
