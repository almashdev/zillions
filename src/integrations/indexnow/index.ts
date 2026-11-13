// IndexNow: tell search engines which addresses changed (Bing, Yandex, Seznam and the others that share the protocol).
// The key is public by design: it is served at /indexnow.txt so the engines can check it belongs to this site.
export interface IndexNow { submit(paths: string[]): Promise<{ ok: boolean; status: number }> }
export const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';
export const validKey = (k: string | undefined | null): k is string => typeof k === 'string' && /^[a-zA-Z0-9-]{8,128}$/.test(k);

export function indexNowBody(origin: string, key: string, paths: string[]) {
  const base = origin.replace(/\/$/, '');
  return { host: new URL(base).host, key, keyLocation: `${base}/indexnow.txt`, urlList: paths.filter((p) => p.startsWith('/')).slice(0, 10000).map((p) => base + (p === '/' ? '/' : p)) };
}

export function indexNow(origin: string, key: string, f: typeof fetch = fetch): IndexNow {
  return {
    async submit(paths) {
      const r = await f(INDEXNOW_ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, body: JSON.stringify(indexNowBody(origin, key, paths)), signal: AbortSignal.timeout(10_000) });
      // 200 and 202 are accepted; 429 is tried again later; 4xx means the key or host is wrong
      return { ok: r.status === 200 || r.status === 202, status: r.status };
    }
  };
}

export class FakeIndexNow implements IndexNow {
  readonly batches: string[][] = [];
  async submit(paths: string[]) { this.batches.push(paths); return { ok: true, status: 200 }; }
}
