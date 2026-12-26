import { beforeEach, describe, expect, test, vi } from 'vitest';

// The staff desk actions that are not one door call (src/server/mobile/desk-custom.ts): each runs the site's own code.
const calls: Array<[string, unknown[]]> = [];
const cores: Array<[string, FormData]> = [];
const proofs: unknown[][] = [];
const chats: unknown[][] = [];
let chatReply: Record<string, unknown> = { ok: true };
vi.mock('@/server/db', () => ({ call: vi.fn(async (fn: string, ...a: unknown[]) => { calls.push([fn, a]); return {}; }), dbMessage: (e: unknown) => (e as Error).message, clearCache: vi.fn() }));
vi.mock('@almash/kit/chat', () => ({ staffAction: vi.fn(async (...a: unknown[]) => { chats.push(a.slice(1)); return chatReply; }) }));
vi.mock('@/server/chat', () => ({ staffChatDb: { id: 'chat-db' } }));
vi.mock('@/server/proofs', () => ({ sendProof: vi.fn(async (...a: unknown[]) => { proofs.push(a); return { ok: true, version: 2 }; }) }));
vi.mock('@/features/learn/server', () => ({ learn: { attempt: vi.fn(async (...a: unknown[]) => { calls.push(['attempt', a]); return { correct: 3, total: 4, passed: false }; }) } }));
vi.mock('@/server/staff-cores', () => {
  const core = (n: string) => vi.fn(async (_s: unknown, f: FormData) => { cores.push([n, f]); return { ok: true, message: `${n} ok`, key: 'zch_secret' }; });
  return { partnerSaveCore: core('partner'), printShopSaveCore: vi.fn(async (_s: unknown, f: FormData) => { cores.push(['shop', f]); return { ok: true, message: 'Saved.', id: ID }; }), investorSaveCore: core('investor'), investmentSendCore: core('investment'), modelSaveCore: core('model'), channelKeyMakeCore: core('key'),
    payoutImportCore: vi.fn(async (_s: unknown, name: string, text: string) => { calls.push(['payout', [name, text]]); return { ok: true, message: '2 lines saved.' }; }) };
});

const admin = { id: 'a1', role: 'admin' } as never;
const support = { id: 's1', role: 'support' } as never;
const ID = '11111111-1111-4111-8111-111111111111';
beforeEach(() => { calls.length = 0; cores.length = 0; proofs.length = 0; chats.length = 0; chatReply = { ok: true }; });
const load = async () => (await import('@/server/mobile/desk-custom')).DESK_CUSTOM;

describe('staff desk custom actions', () => {
  test('a search form answers the address to open, with its query and only a staff path', async () => {
    const d = await load();
    expect(await d.go_search!(support, { path: '/staff/accounting', view: 'gl', from: '2026-11-01', to: '', account: '' })).toEqual({ message: 'Showing.', path: '/staff/accounting?view=gl&from=2026-11-01' });
    await expect(d.go_search!(support, { path: 'https://evil.test/x' })).rejects.toThrow('That page is not available');
  });
  test('chat runs the kit staff action for the signed-in person and shows a refusal in words', async () => {
    const d = await load();
    expect(await d.chat_do!(support, { action: 'reply', id: ID, body: 'Hello' })).toEqual({ message: 'Done.' });
    expect(chats).toEqual([['s1', { action: 'reply', id: ID, body: 'Hello' }]]);
    chatReply = { ok: false, error: 'Take the chat first' };
    await expect(d.chat_do!(support, { action: 'reply', id: ID })).rejects.toThrow('Take the chat first');
    chatReply = { ok: false, error: 'action' };
    await expect(d.chat_do!(support, { action: 'drop' })).rejects.toThrow('That action is not available.');
  });
  test('a new print shop opens on its own page, a saved one stays', async () => {
    const d = await load();
    expect(await d.print_shop_form!(admin, { name: 'Inkwell', slug: 'inkwell', email: 'ink@example.test' })).toEqual({ message: 'Saved.', path: `/staff/print-shops/${ID}` });
    expect(await d.print_shop_form!(admin, { id: ID, name: 'Inkwell', members: '', cap_dtf: 'on' })).toEqual({ message: 'Saved.' });
    expect(cores.map(([n, f]) => [n, f.get('cap_dtf')])).toEqual([['shop', null], ['shop', 'on']]);
  });
  test('bug report triage is Admin only and calls the page action with the Admin id', async () => {
    const d = await load();
    await expect(d.bug_report_update!(support, { id: ID, status: 'fixed' })).rejects.toThrow('This page is for Admin.');
    await d.bug_report_update!(admin, { id: ID, status: 'fixed', note: 'ok', fixed_in: 'r9' });
    expect(calls).toEqual([['bug_report_update', ['a1', { id: ID, status: 'fixed', note: 'ok', fixed_in: 'r9' }]]]);
    await expect(d.bug_report_update!(admin, { id: 'x' })).rejects.toThrow('That report was not found.');
  });
  test('the quiz sends the kit answers and says the score in words', async () => {
    const d = await load();
    const r = await d.academy_quiz!(support, { slug: 'welcome', total: '2', q0: '1', q1: '0' });
    expect(r.message).toBe('3 of 4 right. Not passed yet. Read the lessons again and try once more.');
    expect(calls[0]).toEqual(['attempt', ['s1', 'welcome', [1, 0]]]);
    await expect(d.academy_quiz!(support, { slug: 'welcome', total: '2', q0: '1' })).rejects.toThrow('Answer every question');
  });
  test('the cores get the typed fields as a form, and the channel key is shown once in the answer', async () => {
    const d = await load();
    await d.partner_form!(admin, { name: 'Pia', email: 'pia@example.test' });
    await d.investor_form!(admin, { id: ID, new_key: 'on' });
    await d.investment_send!(admin, { id: ID });
    await d.model_form!(admin, { launchMonth: '2027-01' });
    expect(cores.map(([n, f]) => [n, f.get('name') ?? f.get('id') ?? f.get('launchMonth')])).toEqual([['partner', 'Pia'], ['investor', ID], ['investment', ID], ['model', '2027-01']]);
    expect(cores[1]![1].get('new_key')).toBe('on');
    expect((await d.channel_key_form!(admin, { partner_id: ID, label: 'Shop' })).message).toContain('zch_secret');
  });
  test('the payout file is read as text through the same core, with the 10 MB cap', async () => {
    const d = await load();
    await expect(d.payout_file_import!(admin, {}, null)).rejects.toThrow('Choose the payout report file');
    await expect(d.payout_file_import!(admin, {}, { name: 'big.csv', bytes: new Uint8Array(10_000_001) })).rejects.toThrow('larger than 10 MB');
    expect(await d.payout_file_import!(admin, {}, { name: 'p.csv', bytes: new TextEncoder().encode('a,b\n1,2') })).toEqual({ message: '2 lines saved.' });
    expect(calls).toEqual([['payout', ['p.csv', 'a,b\n1,2']]]);
  });
  test('a proof needs an order and a file, then goes through the site function', async () => {
    const d = await load();
    await expect(d.proof_upload!(support, { order_id: 'nope' }, { name: 'a.pdf', bytes: new Uint8Array([1]) })).rejects.toThrow('That order does not exist.');
    await expect(d.proof_upload!(support, { order_id: ID }, null)).rejects.toThrow('Choose the proof file.');
    expect(await d.proof_upload!(support, { order_id: ID, note: 'Check' }, { name: 'a.pdf', bytes: new Uint8Array([1, 2]) })).toEqual({ message: 'Proof 2 is on its way to the customer.' });
    expect(proofs[0]).toEqual([support, ID, new Uint8Array([1, 2]), 'a.pdf', 'Check']);
  });
});
