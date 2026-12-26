import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DBlock } from '@/features/mobile/desk';

// Lessons, quizzes and guides in the app (src/server/mobile/desks/misc.ts): the words of a lesson, never "[]" (REQ-035).
const state = vi.hoisted(() => ({ signed: true, blocked: false, section: {} as Record<string, unknown> }));
vi.mock('@/server/db', () => ({ call: vi.fn(async () => state.signed), callNamed: vi.fn(), dbMessage: (e: unknown) => (e as Error).message }));
vi.mock('@/server/env', () => ({ env: { origin: 'https://zillions.ink', gscFake: true, google: {} } }));
vi.mock('@/server/chat', () => ({ staffChatDb: {} }));
vi.mock('@/features/learn/server', () => ({ LEARN: { academy: '/staff/academy', guide: '/staff/guides' }, learn: {
  gate: vi.fn(async () => ({ gate: true, blocked: state.blocked })), section: vi.fn(async () => state.section),
  guides: vi.fn(async () => [{ portal: 'staff', title: 'Staff guide', blurb: 'All of it', sections: [{ slug: 'a', title: 'Orders', blurb: '', html: '<ol class="gd-ol"><li><span class="gd-n" aria-hidden="true">1</span><div>Open the <strong>order</strong>.</div></li><li><span class="gd-n" aria-hidden="true">2</span><div>Press Save.</div></li></ol>' }] }])
} }));
const { academySection, guides } = await import('@/server/mobile/desks/misc');
const { firstStep } = await import('@/features/staff/first-step');
const staff = { id: 's1', role: 'sales' } as never;
const visit = (b: typeof academySection, path: string, segs: string[] = [], q = '') => b({ staff, path, segs, query: new URLSearchParams(q) });
const words = (v: unknown): string => JSON.stringify(v, (k, x) => (k === 'fields' ? undefined : x));
beforeEach(() => { state.signed = true; state.blocked = false; state.section = { slug: 'welcome', title: 'Welcome', blurb: '', status: 'open', pass_bps: 8000, last: null,
  lessons: [{ id: 'l1', title: 'Start', seen: false, scenes: [{ caption: 'Open Today.', points: ['Your To-dos', 'Your alerts'] }, { caption: 'See it', visual: { kind: 'dodont', heading: 'Photos', alt: 'x', pairs: [{ do: 'Add a photo', dont: 'Charge with none' }] } }] }],
  questions: [{ id: 'q1', prompt: 'Where first?', options: ['Today', 'Money'] }] }; });

describe('academy in the app', () => {
  it('shows every scene of a lesson: its words, points and picture, and a button to mark it read', async () => {
    const d = (await visit(academySection, '/staff/academy/welcome', ['welcome']))!, t = words(d.blocks);
    for (const w of ['Open Today.', 'Your To-dos', 'Your alerts', 'Photos', 'Add a photo', 'Charge with none']) expect(t).toContain(w);
    expect(t).not.toContain('"text":"[]"');
    const card = d.blocks[0] as Extract<DBlock, { t: 'card' }>;
    expect(card.title).toBe('Lesson 1: Start');
    expect(card.blocks[1]).toMatchObject({ t: 'buttons', acts: [{ action: 'academy_seen', fields: { lesson: 'l1' } }] });
  });
  it('after a failed quiz says which answers were wrong and why, and offers it again', async () => {
    state.section = { ...state.section, last: { score_bps: 0, passed: false, at: '', correct: 0, total: 1, results: [{ id: 'q1', right: false, explain: 'Today lists your work.' }] } };
    const t = words((await visit(academySection, '/staff/academy/welcome', ['welcome']))!.blocks);
    for (const w of ['0 of 1 right', '80 percent', 'Wrong last time. Today lists your work.', 'Take the quiz again']) expect(t).toContain(w);
  });
  it('keeps the steps of a guide as a list', async () => {
    const all = (await visit(guides, '/staff/guides', [], 'portal=staff'))!;
    expect(all.blocks[0]).toMatchObject({ t: 'list', rows: [{ title: 'Orders', path: '/staff/guides?portal=staff&section=a' }] });
    const d = (await visit(guides, '/staff/guides', [], 'portal=staff&section=a'))!;
    expect(d.blocks[0]).toMatchObject({ t: 'page', blocks: [{ t: 'list', ordered: true, items: [[{ text: 'Open the ' }, { text: 'order', bold: true }, { text: '.' }], [{ text: 'Press Save.' }]] }] });
  });
  it('sends a person to the agreement before the academy, and to the academy while the gate is on, with no way round in a circle', async () => {
    state.signed = false; state.blocked = true;
    expect(await firstStep('s1', '/staff/academy/welcome')).toBe('/staff/agreement');
    expect(await firstStep('s1', '/staff/agreement')).toBeNull();
    expect(await firstStep('s1', '/staff/orders')).toBe('/staff/academy');
    state.blocked = false; expect(await firstStep('s1', '/staff/orders')).toBeNull();
  });
});
