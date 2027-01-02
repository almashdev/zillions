// The Zillions API client (server contract: src/features/mobile/contract.ts in the site). Pure TypeScript: no React
// Native import, so it runs under node --test. The token is passed in; storage is session.ts's job.

export const API_VERSION = 1;
export type ApiError = { ok: false; error: string; code: 'auth' | 'not_found' | 'refused' | 'rate' | 'bad_request' | 'update_app' | 'step_up' | 'suspended' | 'in_hand' | 'offline' };
export type Answer<T> = { ok: true; data: T; /** read from the copy on this phone, made then */ savedAt?: number } | ApiError;

export interface Terms { audience: 'customer' | 'shop'; version: number; summary: string; url: string; published: string }
export interface DataCheck { code: string; level: 'blocking' | 'warning'; title: string; text: string; href?: string }
export interface Me { id: string; name: string | null; email: string; unread: number; terms: Terms | null; data_checks: DataCheck[]; roles?: string[] }
export interface OrderItem { id: string; product_name: string; color: string | null; quantity: number; print_method: string | null; line_total_cents: number }
export interface Order { id: string; number: string; status: string; total_cents: number; paid_cents: number; owed_cents: number; currency: string; created_at: string; expected_from: string | null; expected_to: string | null; tracking: string | null; items: OrderItem[] }
/** An invoice without an order, in the list of orders. */
export interface InvoiceLine { number: string | null; token: string; words: string; total_cents: number }
export interface Update { id: string; title: string; body: string | null; link: string | null; urgent: boolean; at: string; read: boolean }
export interface Topic { topic: string; label: string; hint: string; locked: boolean; channels: string[]; on: Record<string, boolean> }
export interface Choices { audience: string; profile: { cadence: 'instant' | 'daily' | 'weekly'; quiet_on: boolean; quiet_from: number; quiet_until: number }; topics: Topic[] }
export interface Rewards { on: boolean; balance: number; points_12m: number; tier: { name: string }; next: { name: string; needs: number } | null; history: Array<{ kind: string; points: number; label: string; at: string }> }
import { askedFirst } from '@almash/kit/native-app/row-first';
import type { Block } from './blocks';
/** A site page as native blocks (server: src/features/mobile/screens.ts). */
export interface ScreenDoc { path: string; title: string; description: string | null; blocks: Block[] }
export interface Meta { version: number; min_build: number; site: string; help: string; privacy: string; terms: string; shop: string; delete_account: string }

import type { Desk, StaffMe } from './desk';
import type { GlanceAnswer, GlanceCard, GlancePhone } from '@almash/kit/native-app/glance';
/** What the widget and the card show, for whoever is signed in. */
type Glanced = Exclude<GlanceAnswer, 'out' | null>;

// method syntax keeps the parameter bivariant: a test fetch that reads only text bodies still fits
type Fetch = { send(url: string, init: { method: string; headers: Record<string, string>; body?: string | FormData }): Promise<{ status: number; json: () => Promise<unknown> }> }['send'];

function makeCall(base: string, build: number, getToken: () => Promise<string | null>, f: Fetch) {
  return async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<Answer<T>> {
    const token = await getToken();
    const headers: Record<string, string> = { accept: 'application/json', 'x-zillions-build': String(build) };
    if (token) headers.authorization = `Bearer ${token}`;
    // a picked file goes as multipart (the runtime sets the boundary); everything else is JSON
    const multipart = typeof FormData !== 'undefined' && body instanceof FormData;
    if (body !== undefined && !multipart) headers['content-type'] = 'application/json';
    try {
      const r = await f(`${base}${path}`, { method, headers, body: body === undefined ? undefined : multipart ? (body as FormData) : JSON.stringify(body) });
      const j = (await r.json().catch(() => null)) as Answer<T> | null;
      if (j && typeof j === 'object' && 'ok' in j) return j.ok && method === 'GET' ? { ...j, data: askedFirst(j.data) } : j;
      return { ok: false, code: 'refused', error: 'Something went wrong. Try again.' };
    } catch {
      return { ok: false, code: 'offline', error: 'No connection. Check your signal and try again.' };
    }
  };
}

export function createApi(base: string, build: number, getToken: () => Promise<string | null>, f: Fetch = fetch as unknown as Fetch) {
  const call = makeCall(base, build, getToken, f);
  const seg = (s: string) => encodeURIComponent(s);
  return {
    meta: () => call<Meta>('GET', '/meta'),
    screen: (path: string) => call<ScreenDoc>('GET', `/screen?path=${encodeURIComponent(path)}`),
    askLink: (email: string) => call<{ sent: boolean }>('POST', '/auth/link', { email }),
    verify: (t: string, platform: 'ios' | 'android', device: string) => call<{ token: string; expires_in_days: number }>('POST', '/auth/verify', { t, platform, device }),
    signOut: () => call<Record<string, never>>('POST', '/auth/sign-out', {}),
    me: () => call<Me>('GET', '/me'),
    invoices: () => call<{ rows: InvoiceLine[] }>('GET', '/invoices'),
    orders: () => call<{ rows: Order[] }>('GET', '/orders'),
    order: (number: string) => call<Order>('GET', `/orders/${seg(number)}`),
    updates: (markRead = false) => call<{ unread: number; deletion_requested_at: string | null; rows: Update[] }>('GET', `/updates?limit=30${markRead ? '&mark_read=1' : ''}`),
    deletion: (d: 'request' | 'withdraw') => call<{ requested: boolean }>('POST', '/account/deletion', { do: d }),
    rewards: () => call<Rewards>('GET', '/rewards'),
    notifications: () => call<Choices>('GET', '/notifications'),
    saveNotifications: (b: { topics: Record<string, { email: boolean; push: boolean; text: boolean }>; cadence: string; quiet_on: boolean; quiet_from: string; quiet_until: string }) => call<Choices>('POST', '/notifications', b),
    termsAck: (t: Terms) => call<Terms | null>('POST', '/terms/ack', { audience: t.audience, version: t.version }),
    pushRegister: (token: string, platform: 'ios' | 'android', device: string) => call<{ id: string }>('POST', '/push', { token, platform, device }),
    pushRemove: (token: string | null) => call<{ n: number }>('POST', '/push/remove', { token }),
    glance: (p: GlancePhone) => call<Glanced>('POST', '/glance', p),
    glanceCard: (c: GlanceCard) => call<{ ok: boolean }>('POST', '/glance/card', c),
    glanceForget: (token: string) => call<Record<string, never>>('POST', '/glance/forget', { token })
  };
}
export type Api = ReturnType<typeof createApi>;

/** The staff client: the same server, the staff token (a customer token never opens these routes). Contract: the /staff routes of src/features/mobile/contract.ts. */
export function createStaffApi(base: string, build: number, getToken: () => Promise<string | null>, f: Fetch = fetch as unknown as Fetch) {
  const call = makeCall(base, build, getToken, f);
  return {
    trade: (code: string, platform: 'ios' | 'android', device: string) => call<{ token: string; expires_in_hours: number; staff: { id: string; name: string; role: string } }>('POST', '/staff/auth/trade', { code, platform, device }),
    signOut: () => call<Record<string, never>>('POST', '/staff/auth/sign-out', {}),
    me: () => call<StaffMe>('GET', '/staff/me'),
    desk: (path: string) => call<Desk>('GET', `/staff/desk?path=${encodeURIComponent(path)}`),
    act: (path: string, action: string, fields: Record<string, string>, file?: { uri: string; name: string; type: string } | null) => {
      if (!file) return call<{ message: string; path?: string; url?: string; look?: true }>('POST', '/staff/act', { path, action, fields });
      const d = new FormData();   // { uri, name, type } is what React Native's FormData sends as a file
      d.append('action', action); d.append('path', path);
      for (const [k, v] of Object.entries(fields)) d.append(k, v);
      d.append('file', file as unknown as Blob);
      return call<{ message: string; path?: string; url?: string; look?: true }>('POST', '/staff/act', d);
    },
    live: () => call<Record<string, number>>('GET', '/staff/live'),
    liveMap: (query: string) => call<unknown>('GET', `/staff/live-map${query}`),
    restore: (note: string) => call<{ message: string }>('POST', '/staff/restore', { note }),
    pushRegister: (token: string, platform: 'ios' | 'android', device: string) => call<{ id: string }>('POST', '/staff/push', { token, platform, device }),
    pushRemove: (token: string | null) => call<{ n: number }>('POST', '/staff/push/remove', { token }),
    glance: (p: GlancePhone) => call<Glanced>('POST', '/staff/glance', p)
  };
}
export type StaffApi = ReturnType<typeof createStaffApi>;

/** The staff app-return link: https://zillions.ink/staff/app-return?code=... or zillions://staff/app-return?code=..., else null. */
export function staffCode(url: string | null | undefined): string | null {
  const m = /^(?:https:\/\/(?:www\.)?zillions\.ink|zillions:\/)\/staff\/app-return\?(?:[^#]*&)?code=([A-Za-z0-9_-]{43})(?:[&#]|$)/.exec(url ?? '');
  return m ? m[1]! : null;
}

/** The one-time token of a sign-in link (https://zillions.ink/account/verify?t=...), else null. */
export function linkToken(url: string | null | undefined): string | null {
  const m = /^https:\/\/(?:www\.)?zillions\.ink\/account\/verify\?(?:[^#]*&)?t=([A-Za-z0-9_-]{20,100})(?:[&#]|$)/.exec((url ?? '').trim());
  return m ? m[1]! : null;
}
/** Minutes after midnight as the site keeps quiet hours, to HH:MM. */
export const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
/** Money in cents as the site shows it (CAD by default). */
export const money = (cents: number, currency = 'CAD') => new Intl.NumberFormat('en-CA', { style: 'currency', currency: currency || 'CAD' }).format((cents || 0) / 100);
/** An order status in plain words, as the site's order page says it (STATUS_LABEL in src/features/orders/OrderSummary.tsx). */
export const statusWords = (s: string) => ({ new: 'Waiting for payment', paid: 'Paid', in_production: 'In production', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled', refunded: 'Refunded' } as Record<string, string>)[s] ?? s.replace(/_/g, ' ');
