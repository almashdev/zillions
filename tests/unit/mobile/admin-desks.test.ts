import { beforeEach, describe, expect, test, vi } from 'vitest';
import { ALLOWED, MONEY_ACTIONS } from '@/server/staff-allowed';
import type { Desk, DAct, DBlock } from '@/features/mobile/desk';

// The Admin desks (src/server/mobile/desks/admin.ts): what each page reads, who may see it, and that every action a
// desk offers is one the act path knows (a door name on the site's allowed list, or a custom handler).
const reads: Record<string, unknown> = {};
const doorCalls: unknown[][] = [];
const role = (r: string, o: object) => ({ role: r, label: r, enabled: false, has_key: true, preview_only: false, note: null, tools: 12, waiting: 2, academy: { sections: 1, passed: 1, trained: true }, done_7d: 1, handed_back_7d: 0, failed_7d: 0, ...o });
const AGENTS = { admin: true, roles: [role('sales', { enabled: true }), role('support', {}), role('finance', { has_key: false })],
  items: [{ id: 'i1', number: 'AG-1001', role: 'sales', source: 'staff', title: 'Look at the lead', status: 'handed_back', outcome: 'Needs a person.', created_at: '2026-12-10T10:00:00Z', finished_at: '2026-12-10T10:05:00Z', asked_by: 'Ada', calls: null }] };
vi.mock('@/server/session', () => ({
  door: vi.fn(async (...a: unknown[]) => { doorCalls.push(a); const name = String(a[2]); if (name in reads) return reads[name]; const e = new Error('no') as Error & { code: string }; e.code = '42501'; throw e; })
}));
vi.mock('@/server/db', () => ({
  call: vi.fn(async (fn: string) => (fn === 'reply_channel_matrix' ? [] : fn === 'agent_overview' ? AGENTS : fn === 'lens_read' ? { totals: { views: 3, sessions: 2, rage: 1, dead: 0, avg_depth: 40 }, pages: [], channels: [] } : fn === 'heal_status' ? reads.heal_status : fn === 'admin_email_rules_read' ? reads.email_rules : {})), callNamed: vi.fn(async () => ({})), clearCache: vi.fn(), dbMessage: (e: unknown) => (e as Error).message
}));
vi.mock('@/features/learn/server', () => ({ LEARN: { academy: '/staff/academy', guide: '/staff/guides' }, learn: { gate: vi.fn(async () => ({ gate: false, blocked: false })), admin: vi.fn(async () => reads.academy), save: vi.fn() } }));
vi.mock('@/server/settings', () => ({ setting: vi.fn(async () => ({ enabled: true, yearly_bps: 3000, lockup_months: 6, payment_day: 15, min_cents: 1_000_000 })) }));
vi.mock('@/server/investor', () => ({ investorDeps: () => ({ call: async () => reads.investors_admin }) }));
vi.mock('@/server/env', () => ({ env: { gscFake: true, google: {}, origin: 'https://shop.example.test' } }));
vi.mock('@/features/orders/OrderSummary', () => ({ cad: (c: number) => `$${(c / 100).toFixed(2)}`, STATUS_LABEL: {} }));
vi.mock('@/lib/clock', () => ({ dayClock: (s: string) => s }));

const admin = { id: 'a1', role: 'admin', name: 'Ada', aal: 'aal2', sid: 's', sfa: 0, mv: 0 } as never;
const sales = { ...(admin as object), role: 'sales' } as never;
const ask = async (staff: never, address: string) => {
  const { readStaffPath } = await import('@/features/mobile/contract');
  const { buildDesk } = await import('@/server/mobile/desks');
  const p = readStaffPath(address)!;
  return buildDesk(staff, p) as Promise<Desk | null>;
};
const acts = (blocks: DBlock[]): DAct[] => blocks.flatMap((b): DAct[] => {
  switch (b.t) {
    case 'card': return acts(b.blocks);
    case 'form': return [b.act];
    case 'buttons': return b.acts;
    case 'list': return b.rows.flatMap((r) => r.acts ?? []);
    case 'thread': return b.reply ? [b.reply] : [];
    default: return [];
  }
});

beforeEach(() => {
  doorCalls.length = 0;
  for (const k of Object.keys(reads)) delete reads[k];
  Object.assign(reads, {
    audit: [{ at: '2026-12-01T10:00:00Z', actor: 'Ada', action: 'setting_set', subject: 'pricing' }],
    company_documents: { rows: [{ id: '11111111-1111-1111-1111-111111111111', kind: 'lease', title: 'Office lease', notes: null, expires_on: '2026-12-20', archived: false, version: 2, days_left: 9,
      current: { id: '22222222-2222-2222-2222-222222222222', size_bytes: 10, created_at: '2026-11-01T10:00:00Z', note: null }, history: [{ id: '22222222-2222-2222-2222-222222222222', version: 2, created_at: '2026-11-01T10:00:00Z', note: null }, { id: '33333333-3333-3333-3333-333333333333', version: 1, created_at: '2026-10-01T10:00:00Z', note: 'first' }] }] },
    ops: { heartbeats: [{ name: 'backup', at: '2026-12-10T03:00:00Z', ok: true, detail: { size_mb: 4 } }], problems: [], site: null, schema: 78, usage: [], pages: { limit_ms: 4000, openings: 5, rows: [{ route: '/staff/orders', openings: 12, usual_ms: 300, slow_ms: 5200, slow: true }] }, jobs: [] },
    payout_approvals: { banks: [{ id: 'b1', holder: 'Pia Print', institution_no: '001', transit_no: '12345', last4: '4242', shop: 'Pia Print' }], waiting: [{ id: 'w1', shop: 'Pia Print', reference: 'P-1', amount_cents: 12000, eligible_at: '2026-12-12', bank_verified: true }], failed: [], on: false },
    rewards: { tiers: [{ code: 'member', name: 'Member', min_points: 0, occasion_pct: 0, perks: ['Codes'] }], actions: [{ code: 'review', label: 'A review', points: 50, on_off: true }], members: [], recent: [] },
    seo: { link: { status: 'not_connected', account_email: null, property: null, last_sync_at: null, last_error: null, window_start: null, window_end: null, clicks: 0, impressions: 0, ctr: null, position: null, sitemap_at: null, sitemap_error: null }, pages: [], queries: [], index: {}, rewrite: [] },
    settings: { settings: [{ key: 'pricing', label: 'Pricing', value: { markup: 2 }, updated_at: '2026-12-01T10:00:00Z' }], tax: [] },
    email_rules: [{ template: 'staff_claim', label: 'A problem report', default: 'digest', mine: null, locked: false }, { template: 'staff_code', label: null, default: 'now', mine: null, locked: true }],
    staff_access: { idle_days: 14, rows: [
      { id: 's1', name: 'Sam Sales', role: 'sales', owner: false, contractor: false, last_seen_at: null, suspended_at: '2026-12-01T00:00:00Z', suspend_reason: 'Idle for 14 days', agreement_signed: false, academy_blocked: false, chats_done: true, asked: 'On leave' },
      { id: 's2', name: 'Ola Owner', role: 'admin', owner: true, contractor: false, last_seen_at: '2026-12-10T10:00:00Z', suspended_at: null, suspend_reason: null, agreement_signed: true, academy_blocked: false, chats_done: true, asked: null }] },
    greetings: { address_ok: true, settings: { enabled: true, discount_bps: 500, max_discount_cents: 5000, valid_days: 14, points: 100 }, rows: [{ code: 'christmas', name: 'Christmas Day', greeting: 'Merry Christmas', message: 'from all of us, a warm day.', solemn: false, enabled: true, next_on: '2027-12-25', last: null }] },
    promos: [{ id: '88888888-8888-8888-8888-888888888888', code: 'BOXING15', headline: 'Boxing Week', percent: 15, min_subtotal_cents: 10000, starts_on: '2026-12-26', ends_on: '2026-12-31', state: 'on', orders: 2, sales_cents: 90000, given_cents: 15000 }],
    terms: [{ audience: 'customer', version: 2, summary: 'New returns terms.', published_at: '2026-12-01T10:00:00Z', accepted: 3 }],
    heal_status: { enabled: true, counts: { open: 0, escalated: 1, healed_7d: 2, healed_by_playbook_7d: 1, attempts_7d: 3 },
      incidents: [{ id: 'i1', number: 7, source: 'x', key: 'k', title: 'Queue stuck', detail: null, state: null, path: null, status: 'escalated', money: false, first_seen: '2026-12-10T10:00:00Z', last_seen: '2026-12-10T10:00:00Z', seen_count: 1, attempts: 1,
        healed_at: null, healed_by: null, escalated_at: null, escalation_reason: 'Tried twice.', resolution_note: null, tried: [] }],
      playbooks: [{ id: 'p1', key: 'k', title: 'Restart the queue', source: 'x', action: 'a', action_label: 'Restart', action_kind: 'db', enabled: true, successes: 2, failures: 0, consecutive_failures: 0, last_run_at: null, disabled_reason: null, builtin: true, learned_from: null }],
      actions: [{ key: 'restart', label: 'Restart', kind: 'db', description: '' }], server: { reported_at: null, web_tag: null, previous_tag: null, deployed_at: null, web_health: null, disk_pct: null, cert_days: null }, note: 'Money is never fixed.' },
    academy: { settings: { pass_bps: 8000, gate: true, updated_at: '' }, paths: [], progress: [], sections: [{ slug: 'one', title: 'One', blurb: 'B', edited: false, edited_at: null, lessons: [{ id: '44444444-4444-4444-4444-444444444444', sort: 0, title: 'L', scenes: [{ caption: 'C' }] }],
      questions: [{ id: '55555555-5555-5555-5555-555555555555', sort: 0, prompt: 'Q?', options: ['A', 'B'], answer: 0, explain: '' }] }] },
    investors_admin: { library: { kinds: [{ key: 'deck', label: 'Deck', items: [{ id: '66666666-6666-6666-6666-666666666666', title: 'Deck', kind: 'deck', version: 1, file_kind: 'link', updated_at: '2026-12-01T10:00:00Z', updated_on: '2026-12-01', link_url: 'https://example.test/d', history: [] }] }] },
      investors: [{ id: '77777777-7777-7777-7777-777777777777', name: 'Ines Investor', email: 'ines@example.test', status: 'active', note: null, created_at: '2026-11-01T10:00:00Z', last_seen_at: null }] }
  });
});

const PAGES = ['/admin', '/admin/academy', '/admin/agents', '/admin/audit', '/admin/company-documents', '/admin/deck', '/admin/investors', '/admin/lens', '/admin/ops', '/admin/payouts', '/admin/promos', '/admin/promos?view=greetings', '/admin/reply-channels', '/admin/rewards', '/admin/self-healing', '/admin/seo', '/admin/settings', '/admin/staff-access', '/admin/terms'];

describe('Admin desks', () => {
  test('a new product row shows its public photo, and none when it has no photo', async () => {
    const p = { slug: 'tee', name: 'Tee', brand: null, methods: ['dtg'], colours: 1 };
    reads.product_news = { ready: [{ ...p, id: 'p1', photo: '/media/tee/abc' }, { ...p, id: 'p2', photo: null }], ready_all: 2, people: 0, address_ok: true, stops_ok: true, runs: [] };
    const list = (await ask(admin, '/admin/promos?view=new'))?.blocks.find((b) => b.t === 'list');
    expect(list?.t === 'list' && list.rows.map((r) => r.image)).toEqual(['https://shop.example.test/media/tee/abc', undefined]);
  });
  test.each(PAGES)('%s is described for an Admin, with a title and blocks', async (path) => {
    const d = await ask(admin, path);
    expect(d?.path).toBe(path.split('?')[0]);
    expect(d?.title.length).toBeGreaterThan(2);
    expect(d?.blocks.length).toBeGreaterThan(0);
  });

  test.each(PAGES)('%s is the closed page for any other role, with no read', async (path) => {
    const d = await ask(sales, path);
    expect(d?.blocks).toEqual([{ t: 'text', text: 'This page is not available for your role.', quiet: true }]);
    expect(doorCalls).toHaveLength(0);
  });

  test('an Admin page that does not exist is not found', async () => {
    expect(await ask(admin, '/admin/nothing')).toBeNull();
  });

  test('every action an Admin desk offers is known to the act path, and money steps are marked', async () => {
    const { CUSTOM } = await import('@/server/mobile/custom');
    const seen = new Set<string>();
    for (const path of PAGES) for (const a of acts((await ask(admin, path))!.blocks)) {
      seen.add(a.action);
      expect(Boolean(ALLOWED[a.action]) || Object.hasOwn(CUSTOM, a.action), `${path}: ${a.action}`).toBe(true);
      if (MONEY_ACTIONS.has(a.action)) expect(a.money, `${path}: ${a.action} moves money`).toBe(true);
    }
    for (const n of ['setting_set', 'staff_access_do', 'terms_publish', 'rewards_do', 'payout_desk_do', 'company_document_save', 'gsc_connect', 'academy_setup', 'heal_do', 'email_rule_set', 'investor_admin', 'deck_calc']) expect(seen.has(n), n).toBe(true);
  });

  test('the Agents page asks an agent that is on, switches only one that is ready, and runs a returned item again', async () => {
    const all = acts((await ask(admin, '/admin/agents'))!.blocks);
    expect(all.find((a) => a.fields?.action === 'ask')!.inputs![0]!.options).toEqual([{ value: 'sales', label: 'sales' }]);
    expect(all.filter((a) => a.fields?.action === 'switch').map((a) => [a.fields!.role, a.fields!.on])).toEqual([['sales', 'false'], ['support', 'true']]);
    expect(all.some((a) => a.fields?.action === 'retry' && a.fields.id === 'i1')).toBe(true);
    expect((await ask(sales, '/staff/agents'))?.title).toBe('Agents');
  });

  test('payouts to banks read the approvals and every send step needs the hub', async () => {
    const d = (await ask(admin, '/admin/payouts'))!;
    expect(doorCalls[0]!.slice(1, 3)).toEqual(['admin_read', 'payout_approvals']);
    const all = acts(d.blocks);
    expect(all.map((a) => a.fields?.what)).toEqual(['switch', 'verify', 'approve']);
    expect(all.every((a) => a.money)).toBe(true);
  });

  test('staff access restores a paused person, and never offers to pause an owner', async () => {
    const d = (await ask(admin, '/admin/staff-access'))!;
    const l = d.blocks[0]!.t === 'list' ? d.blocks[0] : null;
    const [paused, owner] = l!.rows;
    expect(paused!.acts!.map((a) => a.label)).toEqual(['Restore access', 'Mark as contractor']);
    expect(paused!.detail).toContain('Asked back: On leave');
    expect(owner!.acts ?? []).toEqual([]);
  });

  test('settings show each group as fields and send the stored group with them', async () => {
    const d = (await ask(admin, '/admin/settings'))!;
    const a = acts(d.blocks).find((x) => x.action === 'setting_set')!;
    expect(a.fields).toEqual({ key: 'pricing', base: '{"markup":2}' });
    expect(a.inputs).toEqual([expect.objectContaining({ name: 'v0', label: 'Markup', kind: 'number', value: '2' })]);
    expect(acts(d.blocks).filter((x) => x.action === 'email_rule_set')).toHaveLength(1);   // a locked rule has no choice
  });

  test('the audit log can be read for one person, and a bad id reads everyone', async () => {
    await ask(admin, '/admin/audit?actor=not-an-id');
    expect(doorCalls[0]![3]).toEqual({ actor: '' });
  });

  test('the Admin index lists the site menu for Admin', async () => {
    const d = (await ask(admin, '/admin'))!;
    const l = d.blocks[0]!;
    expect(l.t === 'list' && l.rows.map((r) => r.path)).toEqual(['/admin/settings', '/admin/staff-access', '/admin/payouts', '/admin/rewards', '/admin/promos', '/admin/terms', '/admin/agreements', '/admin/company-documents', '/admin/investors', '/admin/deck', '/admin/academy', '/admin/seo', '/admin/lens', '/admin/reply-channels', '/admin/ops', '/admin/self-healing', '/admin/agents', '/admin/audit']);
  });
});

