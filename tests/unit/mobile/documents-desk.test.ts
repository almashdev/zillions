import { expect, test, vi } from 'vitest';
import type { DAct, DBlock } from '@/features/mobile/desk';

// REQ-112: documents to sign in the app: the list opens each one, a live one offers a reminder and a withdrawal, a signed one its PDF.
const ID = '11111111-1111-4111-8111-111111111111';
const state = { d: {} as Record<string, unknown>, lost: [] as string[], asked: [] as unknown[] };
vi.mock('@/server/session', () => ({ door: async (_s: unknown, _k: string, name: string) => (name === 'sign_docs' ? [state.d] : state.d) }));
vi.mock('@/server/sign-docs', () => ({ isRefusal: () => true, signDocs: { act: async (_s: unknown, id: string, b: unknown) => { state.asked.push([id, b]); return { ok: true, lost: state.lost }; } } }));

const signer = { id: 'g1', n: 0, name: 'Robin Example', email: 'robin@example.test', party: 'other', party_id: null, signed_at: null, opened_at: null, link_until: null, ended: false, can_remind: true };
const doc = { id: ID, number: 'DOC-1001', title: 'Wholesale terms', state: 'sent', by: 'Pat', sent_at: '2026-12-26T15:00:00Z', any_signed: false, withdrawn_why: null, signers: [signer] };
const acts = (bs: DBlock[]): DAct[] => bs.flatMap((b) => (b.t === 'list' ? b.rows.flatMap((r) => r.acts ?? []) : b.t === 'form' ? [b.act] : b.t === 'card' ? acts(b.blocks) : []));
const at = async (segs: string[], over: Record<string, unknown> = {}) => {
  state.d = { ...doc, ...over };
  const m = await import('@/server/mobile/desks/documents');
  return (segs.length ? m.documentToSign : m.documents)({ staff: { id: 's1', role: 'sales' } as never, segs, path: '/staff/documents', query: new URLSearchParams() });
};

test('the list opens each document', async () => {
  const l = (await at([]))!.blocks[0]!;
  expect(l.t === 'list' && l.rows[0]!.path).toBe(`/staff/documents/${ID}`);
});
test('a live one offers a reminder and a withdrawal, with a reason once somebody signed; a signed one its PDF only', async () => {
  expect(acts((await at([ID]))!.blocks).map((a) => a.action)).toEqual(['sign_remind', 'sign_withdraw']);
  expect(acts((await at([ID], { any_signed: true }))!.blocks).at(-1)!.inputs![0]!.required).toBe(true);
  const signed = (await at([ID], { state: 'signed' }))!.blocks;
  expect(acts(signed)).toEqual([]);
  expect(signed.some((b) => b.t === 'links' && b.items[0]!.file === 'sign_doc_file')).toBe(true);
  expect(await at(['not-an-id'])).toBeNull();
});
test('the two actions reach the kit, and an email that cannot go out is said at once', async () => {
  const { DESK_CUSTOM } = await import('@/server/mobile/desk-custom');
  const staff = { id: 's1', role: 'sales' } as never;
  await DESK_CUSTOM.sign_remind!(staff, { id: ID, signer: 'g1' });
  expect(state.asked.at(-1)).toEqual([ID, { what: 'remind', signer: 'g1', note: undefined }]);
  state.lost = ['robin@example.test'];
  await expect(DESK_CUSTOM.sign_withdraw!(staff, { id: ID, note: 'Wrong price' })).rejects.toThrow('did not go out');
});
