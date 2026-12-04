'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireLearnAdmin } from '@/features/learn/server';
import { call, dbMessage } from '@/server/db';

// Admin > Self-healing and the Admin's email rules (0064, kit heal and admin-email-quiet): the staff id is the signed-in
// Admin's; the database checks the Admin again.
const back = (ok: boolean, m: string): never => redirect(`/admin/self-healing?ok=${ok ? 1 : 0}&m=${encodeURIComponent(m)}`);
async function run(fn: 'heal_resolve' | 'heal_save_fix' | 'heal_playbook_toggle', p: Record<string, unknown>, done: string): Promise<void> {
  const me = await requireLearnAdmin();
  try { await call(fn, me.id, p); } catch (e) { back(false, dbMessage(e)); }
  back(true, done);
}
export async function healResolve(f: FormData): Promise<void> { await run('heal_resolve', { incident: String(f.get('incident') ?? ''), note: String(f.get('note') ?? '') }, 'Resolved.'); }
export async function healSaveFix(f: FormData): Promise<void> { await run('heal_save_fix', { incident: String(f.get('incident') ?? ''), action: String(f.get('action') ?? '') }, 'Saved to the fix library and resolved.'); }
export async function healToggle(f: FormData): Promise<void> { await run('heal_playbook_toggle', { id: String(f.get('id') ?? ''), enabled: f.get('enabled') === 'true' }, f.get('enabled') === 'true' ? 'Switched on.' : 'Switched off.'); }
export async function emailRuleSet(f: FormData): Promise<void> {
  const me = await requireLearnAdmin();
  try { await call('admin_email_rule_set', me.id, { template: String(f.get('template') ?? ''), mode: String(f.get('mode') ?? '') || null }); }
  catch (e) { redirect(`/admin/settings?m=${encodeURIComponent(dbMessage(e))}`); }
  revalidatePath('/admin/settings');
}
