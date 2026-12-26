// The one way the app talks to the site: a time limit, one quiet retry for reads, the last answer kept for when there is
// no signal, and a flag the screens watch. The copies that stay between starts are the kit's (net-session.ts, kept.ts): an
// answer read from one carries `savedAt`. Pure TypeScript (fetch is passed in), so it runs under node --test.

export type Init = { method: string; headers: Record<string, string>; body?: string | FormData; signal?: AbortSignal };
export type Res = { status: number; json: () => Promise<unknown> };
type Send = (url: string, init: Init) => Promise<Res>;
const NEVER = /[?&](t|token)=|^\/(attest|staff\/live)/;
const MAX_KEPT = 80;

/** A short name for a token, so one person's answers are never shown to the next; the token itself is not kept. */
export function who(auth: string | undefined): string {
  if (!auth) return '-';
  let h = 5381;
  for (let i = 0; i < auth.length; i++) h = ((h * 33) ^ auth.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

export interface NetState { online: boolean; /** when the oldest page on show was loaded, while offline */ from: number | null }

export function createNet(base: string, send: Send, o: { readMs?: number; writeMs?: number; uploadMs?: number; pauseMs?: number; now?: () => number } = {}) {
  const { readMs = 12_000, writeMs = 30_000, uploadMs = 120_000, pauseMs = 700, now = Date.now } = o;
  const kept = new Map<string, { at: number; body: unknown }>();
  const watchers = new Set<() => void>();
  const back = new Set<() => void>();
  let turns = 0;
  let state: NetState = { online: true, from: null };
  const set = (s: NetState) => { if (s.online === state.online && s.from === state.from) return; const was = state; state = s; watchers.forEach((w) => w()); if (!was.online && s.online) back.forEach((b) => b()); };

  async function once(url: string, init: Init, ms: number): Promise<Res> {
    const stop = new AbortController();
    let t: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, no) => { t = setTimeout(() => { stop.abort(); no(new Error('timeout')); }, ms); });
    try { return await Promise.race([send(url, { ...init, signal: stop.signal }), late]); } finally { clearTimeout(t); }
  }
  function remember(key: string, body: unknown) {
    kept.delete(key); kept.set(key, { at: now(), body });
    if (kept.size > MAX_KEPT) kept.delete(kept.keys().next().value!);
  }

  const fetcher: Send = async (url, init) => {
    const path = url.startsWith(base) ? url.slice(base.length) : url;
    const read = init.method === 'GET';
    const upload = typeof FormData !== 'undefined' && init.body instanceof FormData;
    const key = `${who(init.headers.authorization)} ${path}`, turn = turns;
    let r: Res | null = null;
    for (let n = 0; n < (read ? 2 : 1) && !r; n++) {
      if (n) await new Promise((ok) => setTimeout(ok, pauseMs));
      r = await once(url, init, read ? readMs : upload ? uploadMs : writeMs).catch(() => null);
    }
    if (!r) {
      const old = read && !NEVER.test(path) ? kept.get(key) ?? null : null;
      set({ online: false, from: old ? Math.min(old.at, state.from ?? old.at) : state.from });
      if (!old) throw new Error('offline');
      return { status: 200, json: async () => old.body };
    }
    const body = (await r.json().catch(() => null)) as { ok?: unknown; savedAt?: number } | null;
    if (body && typeof body === 'object' && body.savedAt) { set({ online: false, from: Math.min(body.savedAt, state.from ?? body.savedAt) }); return { status: r.status, json: async () => body }; }
    // the site is starting again: what this phone read a moment ago is still right
    const was = read && r.status >= 502 && r.status <= 504 && !NEVER.test(path) ? kept.get(key) : undefined;
    if (was) { set({ online: false, from: Math.min(was.at, state.from ?? was.at) }); return { status: 200, json: async () => was.body }; }
    set({ online: true, from: null });
    if (read && turn === turns && !NEVER.test(path) && body && typeof body === 'object' && body.ok === true) remember(key, body);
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
    /** forget what this app read since it opened (every sign-out); an answer still on its way is not kept either */
    clear: () => { turns++; kept.clear(); }
  };
}
export type Net = ReturnType<typeof createNet>;
