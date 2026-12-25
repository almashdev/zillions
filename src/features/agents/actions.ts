'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { deskAction } from '@almash/kit/agents';
import { needStaff } from '@/features/staff/need';
import { agentDo, agentMessage } from '@/server/agents';
import { env } from '@/server/env';
import { NOTICE } from './notice';

/** The Agents page's forms (REQ-050). What the database answered comes back on the same page, in its own words. */
export async function agentsDo(fd: FormData): Promise<void> {
  const staff = await needStaff();
  const a = deskAction(fd);
  let n: { text: string; bad?: boolean };
  try { n = a ? { text: await agentDo(staff.id, a) } : { text: 'That action is not available.', bad: true }; } catch (e) { n = { text: agentMessage(e), bad: true }; }
  (await cookies()).set(NOTICE, JSON.stringify(n), { httpOnly: true, sameSite: 'strict', secure: env.isProduction, path: '/', maxAge: 8 });
  revalidatePath('/staff/agents'); revalidatePath('/admin/agents');
}
