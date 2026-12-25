import { describe, expect, it } from 'vitest';
import { domainEventCall, fakeSubscriptions, toFacts } from './core';

const sub = (o: Record<string, unknown>) => ({ id: 'sub_1', status: 'active', customer: 'cus_1', cancel_at_period_end: false, metadata: { purpose: 'store_domain', tenant_id: 'f1' }, items: { data: [{ current_period_end: 1800000000 }] }, ...o });
describe('own domain subscription', () => {
  it('reads the period end from the item, or from the subscription in older versions', () => {
    expect(toFacts(sub({})).periodEnd).toBe('2027-01-15T08:00:00.000Z');
    expect(toFacts(sub({ items: undefined, current_period_end: 1800000000 })).periodEnd).toBe('2027-01-15T08:00:00.000Z');
  });
  it('turns our subscription events into the database call, and leaves every other event alone', () => {
    expect(domainEventCall({ type: 'customer.subscription.updated', data: { object: sub({ status: 'past_due' }) } })).toMatchObject({ sub_id: 'sub_1', tenant_id: 'f1', status: 'past_due', deleted: false });
    expect(domainEventCall({ type: 'customer.subscription.deleted', data: { object: sub({ status: 'canceled' }) } })).toMatchObject({ deleted: true });
    expect(domainEventCall({ type: 'customer.subscription.updated', data: { object: sub({ metadata: {} }) } })).toBeNull();
    expect(domainEventCall({ type: 'invoice.paid', data: { object: sub({}) } })).toBeNull();
  });
  it('the fake stops now or at the end of the month', async () => {
    const s = fakeSubscriptions();
    expect(await s.cancel('sub_1', true)).toMatchObject({ status: 'active', cancelAtPeriodEnd: true });
    expect((await s.cancel('sub_1', false)).status).toBe('canceled');
  });
});
