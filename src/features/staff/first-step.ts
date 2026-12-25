import 'server-only';
import { gateAllows } from '@almash/kit/learn';
import { learn, LEARN } from '@/features/learn/server';
import { call } from '@/server/db';

/** Where a staff member has to go before `path` opens, on the site and in the app: the staff agreement comes before the
 *  academy, and while an Admin has the academy gate on, a person's own path is passed before anything else opens. */
export async function firstStep(staffId: string, path: string): Promise<'/staff/agreement' | '/staff/academy' | null> {
  if (path.startsWith(LEARN.academy)) return (await call<boolean>('staff_agreement_signed', staffId).catch(() => true)) ? null : '/staff/agreement';
  return !gateAllows(path, LEARN) && path !== '/staff/agreement' && (await learn.gate(staffId).catch(() => null))?.blocked ? LEARN.academy : null;
}
