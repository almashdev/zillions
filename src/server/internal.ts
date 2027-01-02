import 'server-only';
import { ApiFailure, APPROVAL_ACTIONS, bridgeFailure, createInternalHandler, decodeCursor, parseApprovalAction, parseDoorCall, healthPayload, page, REQUIRED_ACTIONS, type Route, type RouteContext } from '@almash/kit/internal';
import { textStopsRoute } from '@almash/kit/comms';
import { callStepsRoute } from '@almash/kit/src/internal/call-steps.ts';
import { HubKeys } from '@almash/kit/sso';
import { call, dbMessage } from './db';
import { liveMap } from './live-map';
import { env } from './env';
import { STAFF_ROLES } from './session';
import { SCHEMA_MARKER } from '@/lib/schema-marker';

// The internal API v1 the Almash hub reads (hub spec section 7): signed requests only, an actor token for anything a
// person is looking at, money for Admin and Finance. Lists page by keyset: one extra row is read to know there is more.
type Row = Record<string, unknown>;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const MONEY_ROLES = ['admin', 'finance'];
const day = (v: string | null, fallback: number) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : new Date(Date.now() + fallback * 86400_000).toISOString().slice(0, 10));

function list(fn: (c: RouteContext, cur: Row | null) => Promise<Row[]>, cursorOf: (last: Row) => unknown): Route {
  return { async handle(c) {
    const rows = await fn(c, decodeCursor<Row>(c.cursor));
    const p = page(rows, c.limit, cursorOf);
    return { data: p.rows, next_cursor: p.next };
  } };
}

const routes: Record<string, Route> = {
  'GET /health': { async handle() { return { data: healthPayload({ slug: env.slug, version: env.version, schema: SCHEMA_MARKER, dbSchema: String(await call<number>('db_schema')).padStart(4, '0') }) }; } },
  'GET /meta': { async handle() { return { data: { biz: env.slug, name: 'Zillions', roles: [...STAFF_ROLES], order_kinds: ['order'], lead_statuses: ['new', 'contacted', 'won', 'lost', 'spam'],
    order_statuses: ['new', 'paid', 'in_production', 'shipped', 'delivered', 'cancelled', 'refunded'], actions: [...REQUIRED_ACTIONS, ...APPROVAL_ACTIONS], metrics: ['leads_new', 'leads_unassigned', 'orders_open', 'todos_open', 'alerts_open'] } }; } },
  'GET /changes': { async handle() {
    const [todos, alerts, activity, counts, approvals] = await Promise.all([call<Row[]>('internal_todos', 'open', 20, null, null), call<Row[]>('internal_alerts', true, 20, null), call<Row[]>('internal_activity', 20, null), call<Row>('internal_counts'), call<Row[]>('internal_approvals')]);
    return { data: { todos, alerts, activity, counts, approvals } };
  } },
  'GET /todos': list((c, cur) => call<Row[]>('internal_todos', c.url.searchParams.get('status'), c.limit + 1, (cur?.at as string) ?? null, (cur?.id as string) ?? null), (r) => ({ at: r.opened_at, id: r.id })),
  'GET /alerts': list((c, cur) => call<Row[]>('internal_alerts', c.url.searchParams.get('open') === '1', c.limit + 1, (cur?.at as string) ?? null), (r) => ({ at: r.raised_at })),
  'GET /activity': list((c, cur) => call<Row[]>('internal_activity', c.limit + 1, cur?.id ? Number(cur.id) : null), (r) => ({ id: r.id })),
  // r44 port (0022): a Sales actor reads their own leads and the open pool, never another person's
  'GET /leads': list((c, cur) => call<Row[]>('internal_leads_for', c.limit + 1, (cur?.at as string) ?? null, (cur?.id as string) ?? null, c.actor?.role === 'sales' ? c.actor.staff_id : null), (r) => ({ at: r.created_at, id: r.id })),
  'GET /orders': list((c, cur) => call<Row[]>('internal_orders', c.limit + 1, (cur?.at as string) ?? null, (cur?.id as string) ?? null, c.url.searchParams.get('customer_id')), (r) => ({ at: r.placed_at, id: r.id })),
  'GET /staff': list((c, cur) => call<Row[]>('internal_staff', c.limit + 1, (cur?.id as string) ?? null), (r) => ({ id: r.staff_id })),
  'GET /money/summary': { actor: true, roles: MONEY_ROLES, async handle(c) { return { data: await call('internal_money_summary', day(c.url.searchParams.get('from'), -30), day(c.url.searchParams.get('to'), 0)) }; } },
  'GET /money/days': { async handle(c) { return { data: await call('internal_money_days', day(c.url.searchParams.get('from'), -30), day(c.url.searchParams.get('to'), 0)) }; } },
  'GET /customers/changes': list((c, cur) => call<Row[]>('internal_customer_changes', c.limit + 1, (cur?.at as string) ?? null, (cur?.id as string) ?? null), (r) => ({ at: r.updated_at, id: r.id })),
  'GET /customers/lookup': { async handle(c) { return { data: await call('internal_customer_lookup', c.url.searchParams.get('phone') ?? '') }; } },
  'GET /customers/:id': { actor: true, async handle(c) {
    if (!/^[0-9a-f-]{36}$/.test(c.params.id ?? '')) throw new ApiFailure(404, 'not_found', 'Not found.');
    const r = await call<Row | null>('internal_customer', c.params.id);
    if (!r) throw new ApiFailure(404, 'not_found', 'Not found.');
    return { data: r };
  } },
  // the whole list of numbers on STOP from the shared line: their marketing email stops too (0169, REQ-048)
  'POST /comms/stops': textStopsRoute((numbers) => call('text_stops_set', numbers)),
  // what our person agreed in a call on the shared line, for the agent who serves that customer (REQ-162)
  'POST /calls/steps': callStepsRoute((steps) => call('_agent_call_steps', { ...steps })),
  // the hub's word on a person: one flat person, active or ended; then their sessions, by person or one by one
  'POST /staff/sync': { async handle(c) {
    const b = (c.body ?? {}) as { staff_id?: unknown; status?: unknown };
    if (!UUID.test(String(b.staff_id)) || (b.status !== 'active' && b.status !== 'ended')) throw new ApiFailure(400, 'bad_request', 'staff_id and status are required.');
    return { data: { ok: true, known: await call<boolean>('staff_sync', b as Row) } };
  } },
  'POST /staff/revoke': { async handle(c) {
    const b = (c.body ?? {}) as { sid?: unknown; staff_id?: unknown; before?: unknown };   // before: a new authenticator, only the sessions from before that moment
    const sid = typeof b.sid === 'string' && b.sid && b.sid.length <= 100 ? b.sid : null, staff = UUID.test(String(b.staff_id)) ? String(b.staff_id) : null;
    if (!sid && !staff) throw new ApiFailure(400, 'bad_request', 'sid or staff_id is required.');
    if (sid) await call('session_revoke', sid, 'hub');
    if (staff) await call('staff_sessions_end', staff, typeof b.before === 'string' && Number.isFinite(Date.parse(b.before)) ? b.before : null);
    return { data: { ok: true } };
  } },
  // the hub's admin bridge (kit internal/bridge.ts): approvals, and this business's own door for the names it lists
  'GET /approvals': { actor: true, async handle() { return { data: await call<Row[]>('internal_approvals') }; } },
  // the hub's own Live map: every business on one map, for its Admins (REQ-112)
  'GET /live-map': { actor: true, roles: ['admin'], async handle() { return { data: await liveMap.hub() }; } },
  'GET /door/catalog': { actor: true, async handle() { return { data: await call<Row[]>('hub_catalog') }; } },
  'POST /door': { actor: true, async handle(c) {
    const d = parseDoorCall(c.body);
    const run = async () => { try { return await call<Row>('hub_door', c.actor!.staff_id, d.call, d.name, d.params, c.requestId); } catch (e) { throw bridgeFailure((e as { code?: string }).code, dbMessage(e)); } };
    if (!d.call.endsWith('_do')) return { data: await run() };
    if (!c.idempotencyKey) throw new ApiFailure(400, 'idempotency_key_required', 'Idempotency-Key header is required.');
    const key = `${c.keyId}:${c.idempotencyKey}`.slice(0, 200);
    const prior = await call<Row | null>('idem_get', key);
    if (prior) return { data: prior };
    const answer = await run();
    await call('idem_put', key, answer, 86400);
    return { data: answer };
  } },
  'POST /actions': { actor: true, async handle(c) {
    if (!c.idempotencyKey) throw new ApiFailure(400, 'idempotency_key_required', 'Idempotency-Key header is required.');
    const key = `${c.keyId}:${c.idempotencyKey}`.slice(0, 200);
    const prior = await call<Row | null>('idem_get', key);
    if (prior) return { data: prior };
    const ap = parseApprovalAction(c.body);
    let answer: Row;
    try { answer = ap ? await call<Row>('internal_approval_decide', c.actor!.staff_id, ap.id, ap.approve, ap.reason, c.requestId) : await call<Row>('internal_action', (c.body ?? {}) as Row, c.actor!.staff_id); }
    catch (e) { throw new ApiFailure((e as { code?: string }).code === '42501' ? 403 : 422, 'refused', dbMessage(e)); }
    await call('idem_put', key, answer, 86400);
    return { data: answer };
  } }
};

let handler: ((req: Request) => Promise<Response>) | null = null;
export function internalHandler(): (req: Request) => Promise<Response> {
  if (!handler) {
    const keys: Record<string, string | undefined> = {};
    for (const [k, v] of Object.entries(env.internalKeys)) if (k) keys[k] = v;
    handler = createInternalHandler({ slug: env.slug, schemaMarker: SCHEMA_MARKER, keys, hubKeys: new HubKeys(env.hubInternalUrl ?? 'http://hub.invalid'), routes });
  }
  return handler;
}
