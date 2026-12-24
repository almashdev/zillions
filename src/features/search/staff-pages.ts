import type { NavItem } from "@/features/staff/nav";
export interface FoundGroup { key: string; label: string; rows: Array<{ title: string; sub: string; href: string }> }

/** The portal pages whose name has every word typed. */
export function matchPages(nav: readonly NavItem[], q: string): FoundGroup[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const rows = nav.filter(([, t]) => words.every((w) => t.toLowerCase().includes(w))).slice(0, 6).map(([href, title]) => ({ title, sub: "Page", href }));
  return rows.length ? [{ key: "pages", label: "Pages", rows }] : [];
}
