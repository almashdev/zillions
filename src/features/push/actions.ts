'use server';
import { call, dbMessage } from '@/server/db';
import { currentCustomer, currentStaff } from '@/server/session';

// Phone alerts in the store app. The person is always the signed-in one: a customer, or a staff member (one app for
// every role). Nothing here trusts an id sent by the phone.
export interface PushState { role: 'customer' | 'staff'; all: string[]; topics: string[]; chosen: boolean; this_device: boolean; devices: Array<{ id: string; device: string; platform: string; created_at: string; last_sent_at: string | null; this: boolean }> }
async function who(): Promise<Record<string, string> | null> {
  const s = await currentCustomer();
  if (s) return { customer_id: s.id };
  const t = await currentStaff();
  return t ? { staff_id: t.id } : null;
}
export async function pushState(token?: string | null): Promise<PushState | null> {
  const w = await who();
  if (!w) return null;
  try { return await call<PushState>('push_state', { ...w, token: token ?? null }); } catch { return null; }
}
export async function registerPush(d: { token: string; platform: string; device: string }): Promise<{ ok: boolean; message?: string }> {
  const w = await who();
  if (!w) return { ok: false, message: 'Sign in to turn alerts on.' };
  try { await call('push_register', { ...w, token: String(d.token).slice(0, 4096), platform: d.platform, device: String(d.device).slice(0, 80) }); return { ok: true }; } catch (e) { return { ok: false, message: dbMessage(e) }; }
}
export async function unregisterPush(d: { token?: string | null; id?: string }): Promise<{ ok: boolean }> {
  const w = await who();
  if (!w) return { ok: false };
  try { await call('push_unregister', { ...w, token: d.token ?? null, id: d.id ?? null }); return { ok: true }; } catch { return { ok: false }; }
}
export async function setPushTopics(topics: string[]): Promise<{ ok: boolean; message?: string }> {
  const w = await who();
  if (!w) return { ok: false, message: 'Sign in to continue.' };
  try { await call('push_set_topics', { ...w, topics: topics.slice(0, 12) }); return { ok: true }; } catch (e) { return { ok: false, message: dbMessage(e) }; }
}
export async function testPush(): Promise<{ ok: boolean; n: number }> {
  const w = await who();
  if (!w) return { ok: false, n: 0 };
  try { const r = await call<{ n: number }>('push_test', w); return { ok: true, n: r.n }; } catch { return { ok: false, n: 0 }; }
}
