import { expect, test, vi } from 'vitest';
import type { DAct, DBlock } from '@/features/mobile/desk';

// REQ-112: supplier prices and the Joining card of a print shop in the app.
const ID = '11111111-1111-4111-8111-111111111111';
let answer: Record<string, unknown> = {};
vi.mock('@/server/session', () => ({ door: async (_s: unknown, _k: string, name: string) => { if (answer[name] === 'no') throw Object.assign(new Error('no'), { code: '42501' }); return answer[name] ?? null; } }));
const ctx = (role: string, segs: string[] = []) => ({ staff: { id: 's1', role } as never, segs, path: '/staff/x', query: new URLSearchParams() });
const all = (bs: DBlock[]): DBlock[] => bs.flatMap((b) => [b, ...(b.t === 'card' ? all(b.blocks) : [])]);
const acts = (bs: DBlock[]): DAct[] => all(bs).flatMap((b) => (b.t === 'buttons' ? b.acts : []));

const quote = { id: 'q1', supplier: 'Example Blanks', price_terms: 'ddp', unit_price: 4.25, currency: 'CAD', moq: 24, lead_time: '5 days', best: true, ended: false, verified: true };
test('prices side by side, with the lowest marked; a role without access reads that', async () => {
  const { supplierPrices } = await import('@/server/mobile/desks/supplier-prices');
  answer = { sourcing: { suppliers: [], items: [{ id: 'i1', title: 'Black hoodies', work: false, quantity: 100, spec: null, closed: false, about: null, quotes: [quote, { ...quote, id: 'q2', best: false, verified: false }] }, { id: 'i2', title: 'Old', closed: true, quotes: [] }] } };
  const d = (await supplierPrices(ctx('production')))!, l = all(d.blocks).find((b) => b.t === 'list')!;
  expect(d.blocks).toHaveLength(1);
  expect(l.t === 'list' && l.rows.map((r) => [r.trailing, r.badge?.text])).toEqual([['CAD 4.25', 'Lowest price'], ['CAD 4.25', 'To confirm']]);
  answer = { sourcing: 'no' };
  expect((await supplierPrices(ctx('sales')))!.blocks[0]).toMatchObject({ text: 'This page is not available for your role.' });
});

const stage = { code: 'profile', label: 'Methods, rates and address', state: 'current', actor: 'owner', owner_action: 'Add your methods', staff_action: 'Help the shop', call_script: 'Hi {{first_name}}', blockers: ['Your rate for each method'], items: [], href: '/shop/profile', bring: null, where: null, expected: '10 minutes', override: null };
const shop = { id: ID, name: 'Example Press', status: 'approved', email: 'press@example.test', contact_name: 'Pria Press', capabilities: [], service_provinces: [], address: {}, capacity_per_day: 100, open_pieces: 0, jobs_done: 0, jobs: [], payouts: [], rates: [], members: [], created_at: '2026-12-26T15:00:00Z', payout_account: null,
  agreement: { signed: null, waiting: null }, fees: { payout_days: 7, platform_fee: null, changes: [] }, documents: null, first_choice: false, steps: { stage: 'profile', actor: 'owner', stages: [stage], done: 1, total: 5, days_in_stage: 3 } };
test('a shop that is joining: whose turn, what is missing, and a reminder for Production', async () => {
  const { printShop } = await import('@/server/mobile/desks/finance');
  answer = { print_shop: shop };
  const d = (await printShop(ctx('production', [ID])))!, said = JSON.stringify(d.blocks);
  expect(said).toContain('Waiting on the shop. You can help: help the shop');
  expect(said).toContain('Hi Pria');
  expect(acts(d.blocks).map((a) => a.action)).toEqual(['shop_step_nudge']);
  expect(acts((await printShop(ctx('support', [ID])))!.blocks)).toEqual([]);
});
test('the first choice is offered to an Admin on an active shop', async () => {
  const { printShop } = await import('@/server/mobile/desks/finance');
  const first = async (o: object) => { answer = { print_shop: { ...shop, status: 'active', steps: null, ...o } }; return acts((await printShop(ctx('admin', [ID])))!.blocks).find((a) => a.action === 'print_shop_first'); };
  expect((await first({}))!.fields).toEqual({ id: ID, on: 'true' });
  expect((await first({ first_choice: true }))!.fields).toEqual({ id: ID, on: 'false' });
});
