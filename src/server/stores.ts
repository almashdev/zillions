import 'server-only';
import { resolveCname, resolveTxt } from 'node:dns/promises';
import { call, clearCache } from './db';

// The tick checks the own domains print shop stores asked for: a CNAME to the setting's target, or the TXT record with
// the store's token. A verified domain enters the host map, so Caddy's on-demand TLS gets its certificate on the first visit.
export interface DomainCheck { id: string; domain: string; token: string }
export type Resolver = { cname: (d: string) => Promise<string[]>; txt: (d: string) => Promise<string[][]> };
const dns: Resolver = { cname: (d) => resolveCname(d), txt: (d) => resolveTxt(d) };

export async function domainVerified(c: DomainCheck, target: string, r: Resolver = dns): Promise<boolean> {
  const want = target.toLowerCase().replace(/\.$/, '');
  const cname = await r.cname(c.domain).catch(() => [] as string[]);
  if (cname.some((x) => x.toLowerCase().replace(/\.$/, '') === want)) return true;
  const txt = await r.txt(`_zillions-verify.${c.domain}`).catch(() => [] as string[][]);
  return txt.some((parts) => parts.join('') === c.token);
}

export async function checkStoreDomains(r: Resolver = dns): Promise<number> {
  const due = await call<DomainCheck[]>('store_domains_due');
  if (due.length === 0) return 0;
  const target = (await call<{ cname_target?: string } | null>('setting', 'white_label'))?.cname_target ?? 'stores.zillions.ink';
  let ok = 0;
  for (const c of due) {
    const v = await domainVerified(c, target, r);
    await call('store_domain_result', c.id, v);
    if (v) ok++;
  }
  if (ok) clearCache('tenant_map');
  return ok;
}
