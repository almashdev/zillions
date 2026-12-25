// The first own domain plan of a print shop store was a subscription that the card provider renews on its own (migration 0038).
// Nothing starts one any more (Pro, 0106, replaced it): what is left reads its events and stops it. Pure (no server-only), so
// tests drive it. Money is integer cents.
export interface SubscriptionFacts { id: string; status: string; cancelAtPeriodEnd: boolean; periodEnd: string | null; customerId: string | null }
export interface Subscriptions {
  /** atPeriodEnd: the paid month stays; otherwise it ends now (a failed payment past its grace). */
  cancel(id: string, atPeriodEnd: boolean): Promise<SubscriptionFacts>;
}
type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null);
const str = (v: unknown) => (typeof v === 'string' && v ? v : null);

/** A Stripe subscription object as the facts the database needs. The period end sits on the item in current API versions. */
export function toFacts(o: Obj): SubscriptionFacts {
  const item = obj(Array.isArray(obj(o.items)?.data) ? (obj(o.items)!.data as unknown[])[0] : null);
  const end = typeof item?.current_period_end === 'number' ? item.current_period_end : typeof o.current_period_end === 'number' ? o.current_period_end : null;
  const cust = str(o.customer) ?? str(obj(o.customer)?.id);
  return { id: String(o.id), status: String(o.status ?? ''), cancelAtPeriodEnd: o.cancel_at_period_end === true || (typeof o.cancel_at === 'number' && o.cancel_at > 0 && o.status === 'active'),
    periodEnd: end ? new Date(end * 1000).toISOString() : null, customerId: cust };
}

/** The database call for a subscription event of ours (metadata purpose store_domain), or null for any other event. */
export function domainEventCall(e: { type: string; data: { object: Obj } }): Record<string, unknown> | null {
  if (!/^customer\.subscription\.(created|updated|deleted)$/.test(e.type)) return null;
  const o = e.data.object;
  const m = (obj(o.metadata) ?? {}) as Record<string, string>;
  if (m.purpose !== 'store_domain') return null;
  const f = toFacts(o);
  return { sub_id: f.id, tenant_id: m.tenant_id ?? null, customer: f.customerId, status: f.status, cancel_at_period_end: f.cancelAtPeriodEnd, period_end: f.periodEnd, deleted: e.type.endsWith('.deleted') };
}
/** The same, from facts read back after our own cancel (the webhook repeats it later; the database ignores the repeat). */
export const domainEventFromFacts = (f: SubscriptionFacts, tenantId: string, deleted: boolean): Record<string, unknown> =>
  ({ sub_id: f.id, tenant_id: tenantId, customer: f.customerId, status: f.status, cancel_at_period_end: f.cancelAtPeriodEnd, period_end: f.periodEnd, deleted });

export const fakeSubscriptions = (): Subscriptions => ({
  cancel: async (id, atPeriodEnd) => ({ id, status: atPeriodEnd ? 'active' : 'canceled', cancelAtPeriodEnd: atPeriodEnd, periodEnd: new Date(Date.now() + 30 * 86_400_000).toISOString(), customerId: null })
});
