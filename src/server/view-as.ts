import 'server-only';
import { cookies, headers } from 'next/headers';
import { createHash } from 'node:crypto';
import { VIEW_COOKIES, VIEW_HEADER } from '@/lib/view-as';
import { env } from './env';

export const VIEW_COOKIE = env.isProduction ? VIEW_COOKIES[0] : VIEW_COOKIES[1];

/** The hash of the open view's key, or null when this request is nobody's view. Asked by every database call
 *  (src/server/db.ts), also outside a request (the minute tick, a build), where there is none. */
export async function viewKey(): Promise<string | null> {
  try {
    if ((await headers()).get(VIEW_HEADER) !== '1') return null;
    const v = (await cookies()).get(VIEW_COOKIE)?.value;
    return createHash('sha256').update(v ?? '').digest('hex');
  } catch { return null; }
}
