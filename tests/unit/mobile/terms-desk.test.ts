import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { DAct, DBlock } from '@/features/mobile/desk';
import { ALLOWED } from '@/server/staff-allowed';

// Agreements and fees, the papers of a print shop, print shops to write to and calls by appointment in the app (0245 to 0248).
const ID = '11111111-1111-4111-8111-111111111111';
let answer: Record<string, unknown> = {};
vi.mock('@/server/session', () => ({ door: async (_s: unknown, _k: string, name: string) => { if (answer[name] === 'no') throw Object.assign(new Error('no'), { code: '42501' }); return answer[name] ?? null; } }));
vi.mock('@/server/env', () => ({ env: { origin: 'https://zillions.example.test' } }));
const desk = await import('@/server/mobile/desks/terms');
const ctx = (role: string, segs: string[] = []) => ({ staff: { id: 's1', role } as never, segs, path: '/staff/x', query: new URLSearchParams() });
const all = (bs: DBlock[]): DBlock[] => bs.flatMap((b) => [b, ...(b.t === 'card' ? all(b.blocks) : [])]);
const acts = (bs: DBlock[]): DAct[] => all(bs).flatMap((b) => (b.t === 'buttons' ? b.acts : b.t === 'list' ? b.rows.flatMap((r) => r.acts ?? []) : []));
const words = (bs: DBlock[]) => JSON.stringify(bs);
beforeEach(() => { answer = {}; });

describe('agreements', () => {
  const fields = [{ name: 'shop_name', label: 'Shop name', sample: 'Example Press' }];
  const page = (body: string) => ({ kind: 'print_shop', about: 'Signed by each print shop.', fields, notice_days: 14, first_day: '2027-01-16', shops: ['Lake Print'], waiting: [], draft: { title: 'Partner agreement', body, summary: 'Clearer.', sign_by: '2027-02-01', saved_at: '2027-01-02T10:00:00Z', saved_by: 'Ada', seal: 'abc' },
    versions: [{ version: 1, title: 'Partner agreement', body: 'With {{shop_name}}.', summary: null, published_at: '2026-12-01T10:00:00Z', published_by: null, signed: 1 }] });
  test('a draft with a field missing says so and cannot be published; a whole one names who is asked to sign', async () => {
    answer = { agreement: page('With nobody.') };
    let b = (await desk.agreementText(ctx('admin', ['print_shop'])))!.blocks;
    expect(words(b)).toContain('put back: {{shop_name}}'); expect(acts(b).some((a) => a.fields?.do === 'publish')).toBe(false);
    answer = { agreement: page('We work with {{shop_name}}.') };
    b = (await desk.agreementText(ctx('admin', ['print_shop'])))!.blocks;
    expect(words(b)).toContain('We work with Example Press.'); expect(words(b)).toContain('1 shop signed before and is asked by email'); expect(words(b)).toContain('no job stops');
    expect(acts(b).find((a) => a.fields?.do === 'publish')).toMatchObject({ fields: { kind: 'print_shop', seal: 'abc' }, confirm: 'Publish it and email 1 shop now?' });
  });
  test('the list is closed to other roles', async () => { answer = { agreements: 'no', shop_fees: 'no' }; expect(words((await desk.agreements(ctx('sales')))!.blocks)).toContain('not available for your role'); });
});

test('papers: one to check can be approved or sent back, its file opens through the checked address; a role without the right sees no card', () => {
  const paper = { id: ID, kind: 'insurance', title: 'Proof of insurance', status: 'review' as const, file: true, filename: 'a.pdf', bytes: 9, expires_on: '2027-12-31', note: null, reason: null, sent_at: '2027-01-02T10:00:00Z', decided_at: null, created_at: '2027-01-02T10:00:00Z' };
  const b = desk.shopPapers({ id: ID, status: 'active' }, [paper]);
  expect(acts(b).map((a) => a.fields?.do)).toEqual(['approve', 'return', 'ask']);
  expect(all(b).find((x) => x.t === 'links')).toMatchObject({ items: [{ file: 'shop_document', query: { id: ID } }] });
  expect(desk.shopPapers({ id: ID, status: 'active' }, null)).toEqual([]);
});

test('a print shop to write to: the text is read first, then that text is sent with its seal, and a stopped one offers no email', async () => {
  const x = { id: ID, name: 'Lake Print', city: 'Hamilton', province: 'ON', status: 'new', email: 'hello@lakeprint.example.test', created_at: '', last_at: null, follow: false, email_source: 'https://lakeprint.example.test', relevance: 'They screen print', phone: null, methods: ['screen_print'], notes: null, why: null, shop_id: null, added_by: 'Ada', mailing_address: '1 Ink Rd', seal: null, subject: null, body: null, template: { subject: 'Hi', body: 'Text' }, messages: [], next: { n: 1 } };
  answer = { prospect: x };
  expect(acts((await desk.prospect(ctx('sales', [ID])))!.blocks).map((a) => a.fields?.do)).toEqual(['draft', 'save', 'answered', 'close']);
  answer = { prospect: { ...x, subject: 'Hi', body: 'One\n\nTwo', seal: 'sss' } };
  const b = (await desk.prospect(ctx('sales', [ID])))!.blocks;
  expect(acts(b)[0]).toMatchObject({ label: 'Send this email', fields: { do: 'send', seal: 'sss' } }); expect(words(b)).toContain('Unsubscribe with one tap');
  answer = { prospect: { ...x, status: 'stopped', next: { n: null, why: 'They asked us to stop.' } } };
  const stopped = acts((await desk.prospect(ctx('sales', [ID])))!.blocks).map((a) => a.fields?.do);
  expect(stopped).toEqual(['save']);
});

test('calls: my own can be cancelled, a call of somebody who left can be taken, and the calendar address is offered', async () => {
  const c = { id: ID, starts_at: '', ends_at: '', when: 'January 12 at 10:30', state: 'booked', who: 'Sam', topic: 'Your quote', phone: '+1 555 0100', note: null, why: null, by: null, mine: true, with: 'Ada', left: false, url: '/staff/leads/1' };
  const v = { minutes: 30, notice_hours: 4, days_ahead: 21, today: '2027-01-02', hours: { 1: { from: '09:15', to: '12:00' } }, days_off: ['2027-01-05'], available: 0, feed: null, calls: [c, { ...c, id: 'b', mine: false, with: 'Lee', left: true }] };
  answer = { meetings: v };
  let b = (await desk.meetings(ctx('sales')))!.blocks;
  expect(acts(b).map((a) => a.fields?.do)).toEqual(['cancel', 'take', 'hours', 'off', 'on', 'feed_new']);
  const hours = acts(b).find((a) => a.fields?.do === 'hours')!;
  expect(hours.inputs).toHaveLength(14); expect(hours.inputs![0]).toMatchObject({ name: 'from_1', value: '09:15' }); expect(hours.inputs![0]!.options!.some((o) => o.value === '09:15')).toBe(true);
  answer = { meetings: { ...v, feed: 'f'.repeat(64) } };
  b = (await desk.meetings(ctx('finance')))!.blocks;
  expect(words(b)).toContain('webcal://zillions.example.test/calendar/ffff'); expect(acts(b).some((a) => a.fields?.do === 'feed_off')).toBe(true);
  for (const a of acts(b)) expect(ALLOWED[a.action], a.action).toBeTruthy();
});
