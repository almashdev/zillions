import { NextResponse } from 'next/server';
import { callOutsideView } from '@/server/db';
import { siteOrigin } from '@/server/tenant';
import { VIEW_COOKIE, viewKey } from '@/server/view-as';

/** "Stop viewing": ends the view and goes back to the customer's page in the staff portal. */
export async function POST(req: Request) {
  const key = await viewKey();
  const id = key ? await callOutsideView<string | null>('view_as_end', key).catch(() => null) : null;
  const res = NextResponse.redirect(`${await siteOrigin(req)}/staff/customers${id ? `/${id}` : ''}`, 303);
  res.cookies.delete({ name: VIEW_COOKIE, path: '/', secure: VIEW_COOKIE.startsWith('__Host-') });
  return res;
}
