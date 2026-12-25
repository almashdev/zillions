import 'server-only';
import { resolveCname, resolveTxt } from 'node:dns/promises';
import { call, clearCache } from './db';
import { subscriptions } from '@/integrations/subscriptions';

// The tick checks the own domains print shop stores asked for: a CNAME to the setting's target, or the TXT record with
// the store's token. A verified domain enters the host map once its plan is paid (0038), so the server's own-domain
// router gets its certificate on the first visit.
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

/**
 * The own domain plan (0038), on the tick: the last-days reminder, and the end of a plan past its grace or its paid month
 * (the store goes back to its free address). A plan ended for failed payments is stopped at the provider too, so the shop
 * is never billed for a domain that is off.
 */
export async function storeDomainPlans(): Promise<{ ended: number; cancelled: number }> {
  const r = await call<{ ended: number; cancel: string[] }>('store_domains_plan_tick');
  if (r.ended) clearCache('tenant_map');
  let cancelled = 0;
  const subs = r.cancel.length ? subscriptions() : null;
  if (subs) for (const id of r.cancel) { try { await subs.cancel(id, false); cancelled++; } catch { /* the database already ended it; the provider ends it after its own retries */ } }
  return { ended: r.ended, cancelled };
}
