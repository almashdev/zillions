// The one way the app talks to the site: a time limit, one quiet retry for reads, the last answer kept for when there is
// no signal, and a flag the screens watch. Pure TypeScript (storage and fetch are passed in), so it runs under node --test.

export type Init = { method: string; headers: Record<string, string>; body?: string | FormData; signal?: AbortSignal };
export type Res = { status: number; json: () => Promise<unknown> };
type Send = (url: string, init: Init) => Promise<Res>;
export interface Disk { get(k: string): Promise<string | null>; set(k: string, v: string): Promise<unknown>; del(k: string): Promise<unknown> }

/** Reads kept on the phone between starts. Link tokens, staff pages (other people's details) and investor pages are kept in memory only. */
const ON_DISK = /^\/(meta|screen|shop\/(products|checkout|quote-form|contact|home|jobs)|careers|guide|me|orders|updates|rewards|notifications)(\/|\?|$)/;
const NEVER = /[?&](t|token)=|^\/(attest|staff\/live)/;
const MAX_KEPT = 80;
const INDEX = 'zillions-net';

/** A short name for a token, so one person's answers are never shown to the next; the token itself is not kept. */
export function who(auth: string | undefined): string {
  if (!auth) return '-';
  let h = 5381;
  for (let i = 0; i < auth.length; i++) h = ((h * 33) ^ auth.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

export interface NetState { online: boolean; /** when the oldest page on show was loaded, while offline */ from: number | null }

export function createNet(base: string, send: Send, disk?: Disk, o: { readMs?: number; writeMs?: number; uploadMs?: number; pauseMs?: number; now?: () => number } = {}) {
  const { readMs = 12_000, writeMs = 30_000, uploadMs = 120_000, pauseMs = 700, now = Date.now } = o;
  const kept = new Map<string, { at: number; body: unknown }>();
  const watchers = new Set<() => void>();
  const back = new Set<() => void>();
  let state: NetState = { online: true, from: null };
  const set = (s: NetState) => { if (s.online === state.online && s.from === state.from) return; const was = state; state = s; watchers.forEach((w) => w()); if (!was.online && s.online) back.forEach((b) => b()); };

  async function once(url: string, init: Init, ms: number): Promise<Res> {
    const stop = new AbortController();
    let t: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, no) => { t = setTimeout(() => { stop.abort(); no(new Error('timeout')); }, ms); });
    try { return await Promise.race([send(url, { ...init, signal: stop.signal }), late]); } finally { clearTimeout(t); }
  }
  async function remember(key: string, body: unknown, toDisk: boolean) {
    kept.delete(key); kept.set(key, { at: now(), body });
    if (kept.size > MAX_KEPT) kept.delete(kept.keys().next().value!);
    if (!toDisk || !disk) return;
    try {
      const list = (JSON.parse((await disk.get(INDEX)) ?? '[]') as string[]).filter((k) => k !== key);
      list.push(key);
      while (list.length > MAX_KEPT) await disk.del(`${INDEX}:${list.shift()!}`);
      await disk.set(`${INDEX}:${key}`, JSON.stringify({ at: now(), body }));
      await disk.set(INDEX, JSON.stringify(list));
    } catch { /* a full phone only means no offline copy */ }
  }
  async function recall(key: string): Promise<{ at: number; body: unknown } | null> {
    const hit = kept.get(key);
    if (hit) return hit;
    try { const raw = await disk?.get(`${INDEX}:${key}`); return raw ? (JSON.parse(raw) as { at: number; body: unknown }) : null; } catch { return null; }
  }

  const fetcher: Send = async (url, init) => {
    const path = url.startsWith(base) ? url.slice(base.length) : url;
    const read = init.method === 'GET';
    const upload = typeof FormData !== 'undefined' && init.body instanceof FormData;
    const key = `${who(init.headers.authorization)} ${path}`;
    let r: Res | null = null;
    for (let n = 0; n < (read ? 2 : 1) && !r; n++) {
      if (n) await new Promise((ok) => setTimeout(ok, pauseMs));
      r = await once(url, init, read ? readMs : upload ? uploadMs : writeMs).catch(() => null);
    }
    if (!r) {
      const old = read && !NEVER.test(path) ? await recall(key) : null;
      set({ online: false, from: old ? Math.min(old.at, state.from ?? old.at) : state.from });
      if (!old) throw new Error('offline');
      return { status: 200, json: async () => old.body };
    }
    const body = await r.json().catch(() => null);
    set({ online: true, from: null });
    if (read && !NEVER.test(path) && body && typeof body === 'object' && (body as { ok?: unknown }).ok === true) void remember(key, body, ON_DISK.test(path));
    return { status: r.status, json: async () => body };
  };
  return {
    fetch: fetcher,
    get: () => state,
    subscribe: (w: () => void) => { watchers.add(w); return () => { watchers.delete(w); }; },
    /** called once each time the connection comes back: the screens on show load again */
    onBack: (b: () => void) => { back.add(b); return () => { back.delete(b); }; },
    /** ask the site for a sign of life; true when it answered */
    ping: async () => { const ok = await fetcher(`${base}/meta`, { method: 'GET', headers: { accept: 'application/json' } }).then(() => state.online, () => false); return ok; },
    /** forget every kept answer (sign-out) */
    clear: async () => {
      kept.clear();
      try { for (const k of JSON.parse((await disk?.get(INDEX)) ?? '[]') as string[]) await disk!.del(`${INDEX}:${k}`); await disk?.del(INDEX); } catch { /* nothing kept */ }
    }
  };
}
export type Net = ReturnType<typeof createNet>;
