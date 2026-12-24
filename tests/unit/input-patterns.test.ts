import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

// Browsers read an input's pattern with the v flag: [a-z0-9-] is an error there, and the browser then drops the whole check without a word.
it('every input pattern is one the browser can read', () => {
  const files = (readdirSync('src', { recursive: true }) as string[]).filter((f) => f.endsWith('.tsx'));
  const bad = files.flatMap((f) => [...readFileSync(join('src', f), 'utf8').matchAll(/\spattern="([^"]+)"/g)].flatMap((m) => { try { new RegExp(m[1]!, 'v'); return []; } catch { return [`${f}: ${m[1]}`]; } }));
  expect(bad).toEqual([]);
});
