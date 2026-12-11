import { NextResponse } from 'next/server';
import { allowed, currentStaff } from '@/server/session';
import { mintAppCode } from '@/server/mobile/staff';
import { originOf } from '@/server/http';

// Staff sign-in for the native app (REQ-094). The app opens this address in the phone's browser (Linking.openURL, never
// a web view). A signed-in aal2 staff session gets a one-time code (hashed, 2 minutes, single use) and is sent to
// the universal link that opens the app, which trades the code for its own staff token. A signed-out person goes to the
// hub sign-in first and comes back here. A break-glass session is refused (it is for the web only).
export const dynamic = 'force-dynamic';
const H = { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' };
export async function GET(req: Request) {
  const origin = originOf(req);
  const staff = await currentStaff();
  if (!staff) return NextResponse.redirect(`${origin}/sso/start?next=${encodeURIComponent('/staff/app-link')}`, { status: 302, headers: H });
  if (!(await allowed('staff_app_link', 10, '10 minutes'))) return new NextResponse('Too many tries. Wait a few minutes and try again.', { status: 429, headers: H });
  const r = await mintAppCode(staff);
  if (!r.ok) return new NextResponse(r.message, { status: r.status, headers: { ...H, 'content-type': 'text/plain; charset=utf-8' } });
  return NextResponse.redirect(`${origin}/staff/app-return?code=${r.code}`, { status: 303, headers: H });
}
