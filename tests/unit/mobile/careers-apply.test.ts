import { beforeEach, describe, expect, test, vi } from 'vitest';

// POST /careers/apply: the almash.ca form sent from the app. The rules are the site's, the hub does the saving.
const hub = vi.fn();
const queued: Array<[string, string, Record<string, unknown>]> = [];
let limit = true;
vi.mock('@/server/session', () => ({ allowed: vi.fn(async () => limit), hubCall: (...a: unknown[]) => hub(...a) }));
vi.mock('@/server/attest', () => ({ attestGate: vi.fn(async () => ({ allow: true, outcome: 'off' })) }));
vi.mock('@/server/email', () => ({ queueEmail: vi.fn(async (t: string, to: string, v: Record<string, unknown>) => { queued.push([t, to, v]); }) }));
vi.mock('@/server/careers', () => ({ openRoles: vi.fn(async () => ({ roles: [
  { id: 'press-crew', title: 'Press Crew', applicantCountries: ['CA', 'PH'] }, { id: 'sales-open', title: 'Sales', applicantCountries: [] }], allRolesUrl: 'x', reachable: true })) }));

const good = { role: 'press-crew', name: 'Sam Doe', email: 'Sam@Example.test', phone: '', country: 'ca', experience: 'Two years on a print crew.', about: 'Hello' };
const post = (b: unknown) => new Request('https://zillions.test/api/m/v1/careers/apply', { method: 'POST', body: JSON.stringify(b) });
const run = async (b: unknown) => { const { careersApply } = await import('@/server/mobile/careers'); const r = await careersApply(post(b)); return { status: r.status, j: (await r.json()) as { ok: boolean; error?: string; code?: string } }; };
beforeEach(() => { hub.mockReset(); queued.length = 0; limit = true; hub.mockResolvedValue({ status: 200, message: null, body: { data: { id: 'c1', duplicate: false } } }); });

describe('careers apply', () => {
  test('a good form goes to the hub with the app source and queues the confirmation', async () => {
    const r = await run(good);
    expect(r).toEqual({ status: 200, j: { ok: true, data: { applied: true } } });
    expect(hub).toHaveBeenCalledWith('/internal/v1/careers/apply', { role: 'press-crew', name: 'Sam Doe', email: 'sam@example.test', phone: null, country: 'CA', answers: { experience: good.experience, about: 'Hello' }, source: 'zillions app' });
    expect(queued).toEqual([['applicant_application_received', 'sam@example.test', { first_name: 'Sam', role: 'Press Crew' }]]);
  });
  test('a duplicate application sends no second email', async () => {
    hub.mockResolvedValue({ status: 200, message: null, body: { data: { id: 'c1', duplicate: true } } });
    expect((await run(good)).status).toBe(200);
    expect(queued).toEqual([]);
  });
  test('missing answers are listed in the site words and reach nothing', async () => {
    const r = await run({ role: 'sales-open' });
    expect(r.status).toBe(422);
    expect(r.j.error).toContain('Name: add your full name.');
    expect(r.j.error).toContain('Experience: tell us about your experience in a few sentences.');
    expect(hub).not.toHaveBeenCalled();
  });
  test('a country the role does not take is refused by name', async () => {
    const r = await run({ ...good, country: 'US' });
    expect(r.status).toBe(422);
    expect(r.j.error).toBe('Country: this role is not open to applicants in United States right now.');
  });
  test('a role that is not open is not found', async () => {
    expect((await run({ ...good, role: 'nope' })).status).toBe(404);
    expect(hub).not.toHaveBeenCalled();
  });
  test('the sixth try in an hour is refused before the hub', async () => {
    limit = false;
    const r = await run(good);
    expect(r.status).toBe(429);
    expect(hub).not.toHaveBeenCalled();
  });
  test('the hub\'s plain refusals pass through', async () => {
    hub.mockResolvedValue({ status: 429, message: 'That is a lot of applications in one day. Try again tomorrow.', body: null });
    expect(await run(good)).toEqual({ status: 429, j: { ok: false, code: 'rate', error: 'That is a lot of applications in one day. Try again tomorrow.' } });
    hub.mockResolvedValue({ status: 409, message: 'This role is no longer open.', body: null });
    expect((await run(good)).status).toBe(409);
  });
  test('a hub that is down or not yet updated gives the save-failed words and queues nothing', async () => {
    hub.mockResolvedValue({ status: 403, message: 'Applications come through almash.ca.', body: null });
    const r = await run(good);
    expect(r.status).toBe(502);
    expect(r.j.error).toContain('We could not save your application just now.');
    hub.mockRejectedValue(new Error('hub not configured'));
    expect((await run(good)).status).toBe(502);
    expect(queued).toEqual([]);
  });
});
