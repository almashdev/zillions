import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The site says less at the top of each staff page; the app reads its own words from the desks and had kept the long ones.
describe('the line under a title in the app (REQ-037)', () => {
  it('is as short as on the site', () => {
    const dir = 'src/server/mobile/desks/', long: string[] = [];
    for (const f of readdirSync(dir)) for (const m of readFileSync(dir + f, 'utf8').matchAll(/purpose: ('(?:[^'\\]|\\.)*'|"[^"]*"|`[^`$]*`)/g)) if (m[1]!.length > 112) long.push(`${f}: ${m[1]}`);
    expect(long).toEqual([]);
  });
});
