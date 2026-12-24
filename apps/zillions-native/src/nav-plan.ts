// What opening an address does to the stack: a tab's own address opens that tab, a page already behind this one is gone
// back to, the same page with other filters replaces itself, everything else opens on top. Pure, tested with node --test.
export type Plan = { do: 'tab'; portal: string; tab: string } | { do: 'back'; steps: number } | { do: 'replace' } | { do: 'push' };
export type Tabs = Record<string, { portal: string; tab: string }>;
const pathOf = (a: string) => { const p = a.split(/[?#]/)[0]!; return p.length > 1 ? p.replace(/\/+$/, '') : p; };

export function planNav(stack: readonly string[], address: string, tabs: Tabs, portals: readonly string[]): Plan {
  const tab = address.includes('?') ? undefined : tabs[pathOf(address)];
  if (tab && portals.includes(tab.portal)) return { do: 'tab', ...tab };
  const at = stack.lastIndexOf(address);
  if (at >= 0 && at < stack.length - 1) return { do: 'back', steps: stack.length - 1 - at };
  const top = stack[stack.length - 1];
  if (top !== undefined && pathOf(top) === pathOf(address)) return { do: 'replace' };
  return { do: 'push' };
}
/** An address of the site as a path; null for mail, phone and other sites (the phone opens those). */
export function sitePath(address: string, site: string): string | null {
  if (address.startsWith('/')) return address;
  if (address === site) return '/';
  if (address.startsWith(`${site}/`) || address.startsWith(`${site}?`)) return address.slice(site.length) || '/';
  const m = /^https:\/\/(?:www\.)?zillions\.ink(\/[^\s]*)?$/.exec(address);
  return m ? m[1] ?? '/' : null;
}
