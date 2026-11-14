import 'server-only';
import { createLearn, type LearnRpc } from '@almash/kit/learn';
import { redirect } from 'next/navigation';
import { callNamed } from '@/server/db';
import { currentStaff } from '@/server/session';

// Guides, academy and investor deck (kit learn, docs/kit/guides-academy-deck.md in the platform repo). Every call is a
// function of schema app from the learn migration; the staff id always comes from the signed-in session.
const learnRpc: LearnRpc = callNamed as unknown as LearnRpc;
export const learn = createLearn(learnRpc);
export const LEARN = { guide: '/staff/guides', academy: '/staff/academy', setup: '/admin/academy', deck: '/admin/deck' } as const;

/** The academy setup and the investor deck: Admin only. */
export async function requireLearnAdmin() {
  const staff = await currentStaff();
  if (!staff) redirect('/sso/start');
  if (staff.role !== 'admin') redirect('/staff');
  return staff;
}
