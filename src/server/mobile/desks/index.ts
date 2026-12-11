import 'server-only';
import type { Desk } from '@/features/mobile/desk';
import type { readStaffPath } from '@/features/mobile/contract';
import type { Staff } from '../../session';
import type { Builder } from './kit';
import { today } from './today';
import { alerts } from './alerts';

// One builder per staff page (src/app/staff/**/page.tsx). Each reads what the site's page reads (the same
// door names and the same rules) and describes it as a desk; the app draws it. A page nobody listed is a 404.
// `:id` takes one segment. The most specific pattern first.
export const DESKS: ReadonlyArray<{ pattern: string; build: Builder }> = [
  { pattern: '/staff', build: today },
  { pattern: '/staff/alerts', build: alerts }
];

function match(pattern: string, segs: string[]): string[] | null {
  const want = pattern.split('/').filter(Boolean).slice(1);
  if (want.length !== segs.length) return null;
  const ids: string[] = [];
  for (let i = 0; i < want.length; i++) {
    if (want[i]!.startsWith(':')) ids.push(segs[i]!);
    else if (want[i] !== segs[i]) return null;
  }
  return ids;
}

export async function buildDesk(staff: Staff, p: NonNullable<ReturnType<typeof readStaffPath>>): Promise<Desk | null> {
  for (const d of DESKS) {
    const ids = match(d.pattern, p.segs);
    if (ids) return d.build({ staff, segs: ids, query: p.query, path: p.path });
  }
  return null;
}
