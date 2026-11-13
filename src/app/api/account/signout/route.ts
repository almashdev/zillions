import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { call } from '@/server/db';
import { CUSTOMER_COOKIE, sha256 } from '@/server/session';
import { originOf } from '@/server/http';

export async function POST(req: Request) {
  const jar = await cookies();
  const v = jar.get(CUSTOMER_COOKIE)?.value;
  if (v) await call('session_end', sha256(v)).catch(() => {});
  jar.delete(CUSTOMER_COOKIE);
  return NextResponse.redirect(`${originOf(req)}/`, 303);
}
