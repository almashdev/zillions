import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { stuck, type StuckPayout } from '@/features/staff/stuck-payout';
import { PRIVATE } from '@/server/live-map';

// 0104: the Live map's private pages and beacon, and the ways out of a payout that did not go (REQ-112, REQ-088).
describe('live map', () => {
  it('never stores a page that holds a private link, and does store the ones a sale goes through', () => {
    for (const p of ['/q/abc', '/order/abc', '/po/x', '/sizes/x', '/sign/x', '/investor/x', '/partner/x', '/unsubscribe']) expect(PRIVATE.test(p), p).toBe(true);
    for (const p of ['/', '/cart', '/checkout', '/quote', '/partners', '/print-shops', '/product/tee']) expect(PRIVATE.test(p), p).toBe(false);
  });
  it('the page beats every 45 seconds and says goodbye, and a staff browser is left out', () => {
    expect(readFileSync('src/features/track/Beacon.tsx', 'utf8')).toMatch(/45_000[\s\S]*pagehide/);
    expect(readFileSync('src/server/live-map.ts', 'utf8')).toMatch(/cookieName\(env\.slug\), 'zil_staff'/);
  });
});
describe('a payout that did not go', () => {
  const f = (o: Partial<StuckPayout>): StuckPayout => ({ id: '1', shop: 'Shop', reference: 'ZJ-1', amount_cents: 5000, error: null, status: 'failed', request_id: null, transfer_id: null, hand: false, ...o });
  it('asks for the tick exactly where the database does', () => {
    expect(stuck(f({}))).toMatchObject({ release: { tick: null }, cancel: { tick: null } });
    expect(stuck(f({ request_id: 'payout_1' }))).toMatchObject({ release: { tick: null }, cancel: { tick: 'I looked in Airwallex and there is no transfer' }, ids: 'Request id payout_1' });
    expect(stuck(f({ status: 'sent', request_id: 'payout_1', transfer_id: 'tr_1' })).release?.tick).toBe('I cancelled transfer tr_1 in Airwallex');
    expect(stuck(f({ status: 'pending', request_id: 'payout_1' })).release).toBeNull();
  });
});
