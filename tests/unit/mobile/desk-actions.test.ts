import { readdirSync, readFileSync } from 'node:fs';
import { expect, test, vi } from 'vitest';

vi.mock('server-only', () => ({}));

// Every button and form of the staff app names an action; one the server does not know is refused whoever presses it.
test('every action a staff app page offers has a handler', async () => {
  const [{ ALLOWED }, { CUSTOM }] = await Promise.all([import('@/server/staff-allowed'), import('@/server/mobile/custom')]);
  const dir = 'src/server/mobile/desks/', used = new Set<string>();
  for (const f of readdirSync(dir)) for (const m of readFileSync(dir + f, 'utf8').matchAll(/\bact\(\s*(?:[^'(),]*\? )?'([a-z_]+)'(?: : '([a-z_]+)')?/g)) { used.add(m[1]!); if (m[2]) used.add(m[2]); }
  expect(used.size).toBeGreaterThan(60);
  expect([...used].filter((a) => !ALLOWED[a] && !CUSTOM[a])).toEqual([]);
});
