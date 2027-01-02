import { NextResponse } from 'next/server';
import { door, currentStaff, newToken, sha256 } from '@/server/session';
import { dbMessage } from '@/server/db';
import { siteOrigin } from '@/server/tenant';
import { VIEW_COOKIE } from '@/server/view-as';
import { viewKeyMade } from '@/lib/view-as';
import { env } from '@/server/env';

/** The "View as" form of a customer's page (Admin; the door refuses everyone else): opens the account read only for 30 minutes. */
export async function POST(req: Request) {
  const staff = await currentStaff(), origin = await siteOrigin(req);
  if (!staff) return NextResponse.redirect(`${origin}/sso/start`, 303);
  const f = await req.formData().catch(() => null), id = String(f?.get('id') ?? '');
  if (!/^[0-9a-f-]{36}$/.test(id)) return new NextResponse('That account is not there any more.', { status: 404 });
  const key = viewKeyMade(newToken());
  try {
    const r = await door<{ shop: boolean }>(staff, 'admin_do', 'view_as', { id, reason: String(f?.get('reason') ?? ''), token_hash: sha256(key) });
    const res = NextResponse.redirect(`${origin}${r.shop ? '/shop' : '/account'}`, 303);
    res.cookies.set(VIEW_COOKIE, key, { path: '/', httpOnly: true, secure: env.isProduction, sameSite: 'lax', maxAge: 12 * 60 * 60 });
    return res;
  } catch (e) { return new NextResponse(dbMessage(e), { status: 403, headers: { 'content-type': 'text/plain; charset=utf-8' } }); }
}
