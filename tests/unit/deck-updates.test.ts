import { expect, test } from 'vitest';
import { deckUpdates } from '@/content/deck-updates';

test('an investor reads what was made, never how it was built or tested', () => {
  expect(deckUpdates.length).toBeGreaterThan(10);
  for (const u of deckUpdates) {
    const all = [u.title, u.summary, ...u.points].join('\n');
    expect(all, u.id).not.toMatch(/schema|marker|docs\/|scripts\/|\bCI\b|\bfake\b|Stripe|Helcim|unit test|\bbefore,|\bMVP\b|Release R?\d|Built 20\d\d/i);
    expect(u.title.length, u.id).toBeGreaterThan(5);
    expect(u.summary.length, u.id).toBeGreaterThan(10);
  }
});
