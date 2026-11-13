import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { call } from '@/server/db';
import { currentStaff } from '@/server/session';
import { STAFF_COOKIE } from '@/server/sso';
import { originOf } from '@/server/http';

export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const s = await currentStaff();
  if (s) await call('session_revoke', s.sid, 'sign_out').catch(() => {});
  (await cookies()).delete(STAFF_COOKIE);
  return NextResponse.redirect(`${originOf(req)}/`, 303);
}
