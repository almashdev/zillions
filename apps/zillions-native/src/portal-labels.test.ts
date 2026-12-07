import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as L from './portal-labels.ts';

// The site's own files are the source of every word. Skipped when the app is built on its own, outside the site's repo.
const site = new URL('../../../src/', import.meta.url).pathname;
const path = (p: string) => site + p;
const read = (p: string) => (existsSync(path(p)) ? readFileSync(path(p), 'utf8') : null);
const files = ['features/shop/labels.ts', 'features/shop/claims.ts', 'features/orders/OrderSummary.tsx', 'features/proofs/OrderProofs.tsx', 'features/investors/model.ts', 'server/investors.ts', 'app/sign/[token]/page.tsx', 'app/shop/(skeleton)/store/page.tsx']
  .map(read);

test('every portal word is in a site file', { skip: files.some((f) => f === null) }, () => {
  const all = files.join('\n').replace(/\\'/g, "'");
  const missing: string[] = [];
  for (const [name, v] of Object.entries(L)) {
    const words = Array.isArray(v) ? v.flatMap((x) => (Array.isArray(x) ? x.slice(1) : [x])) : Object.values(v as Record<string, unknown>).flatMap((x) => (typeof x === 'string' ? [x] : x && typeof x === 'object' && 'label' in x ? [(x as { label: string }).label] : []));
    for (const w of words) if (typeof w === 'string' && w.length > 3 && !all.includes(w) && name !== 'PROVINCES') missing.push(`${name}: ${w}`);
  }
  assert.deepEqual(missing, []);
});
