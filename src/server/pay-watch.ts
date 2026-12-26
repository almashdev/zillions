import 'server-only';
import { contentPolicy } from '@/lib/csp';
import { siteData } from './settings';

/** What is wrong with a page that takes cards, as a visitor gets it: a changed security header, or a script that is not ours. Empty when all is well. */
export function payPageFaults(path: string, policy: string | null, html: string): string[] {
  const nonce = /'nonce-([^']+)'/.exec(policy ?? '')?.[1];
  if (!policy || !nonce) return ['The page has no content security policy.'];
  const out = policy === contentPolicy(path, nonce) ? [] : ['The content security policy is not the one the site sends.'];
  for (const [tag] of html.matchAll(/<script\b[^>]*>/gi)) {
    const src = /\bsrc="([^"]*)"/i.exec(tag)?.[1];
    if (src !== undefined && !src.startsWith('/_next/')) out.push(`A script from elsewhere: ${src.slice(0, 120)}`);
    else if (!tag.includes(`nonce="${nonce}"`)) out.push('A script without the page\'s own mark.');
  }
  return [...new Set(out)];
}

/** Once a day the card pages are read from outside, as a visitor gets them. An address with no order has the same frame and the same rules. */
export async function watchPayPages(): Promise<void> {
  const origin = (await siteData()).settings.site.origin;
  for (const path of ['/order/pay-page-check', '/pay/pay-page-check']) {
    const r = await fetch(origin + path, { signal: AbortSignal.timeout(15_000), headers: { 'user-agent': 'zillions-pay-watch' } });
    if (r.status !== 404 && r.status !== 200) throw new Error(`${path} answered ${r.status}`);
    const faults = payPageFaults(path, r.headers.get('content-security-policy'), await r.text());
    if (faults.length) throw new Error(`${path}: ${faults.join(' ')}`);
  }
}
