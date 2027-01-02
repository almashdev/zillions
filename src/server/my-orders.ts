import 'server-only';
import type { Order } from '@/types/database';
import { call } from './db';
import { currentTenant } from './tenant';
import { viewKey } from './view-as';

// What a signed-in customer sees of the store they are in. A host that is no store of ours shows nothing.
/** Their orders, newest first, or the one with this number. */
export async function myOrders<T = Order>(customer: string, number: string | null = null): Promise<T[]> {
  const store = (await currentTenant())?.id;
  return store ? call<T[]>('customer_orders', customer, number, store) : [];
}
export interface Notices { unread: number; deletion_requested_at: string | null; rows: Array<{ id: string; title: string; body: string; link: string; urgent: boolean; at: string; read: boolean }> }
export async function myNotices(customer: string, limit: number): Promise<Notices> {
  const store = (await currentTenant())?.id;
  return store ? call<Notices>('customer_notices', customer, limit, store) : { unread: 0, deletion_requested_at: null, rows: [] };
}
/** Marks what myNotices shows as read; an Admin who looks at the account leaves them as they are. */
export async function readMyNotices(customer: string): Promise<void> {
  if (await viewKey()) return;
  const store = (await currentTenant())?.id;
  if (store) await call('customer_notices_read', customer, store);
}
