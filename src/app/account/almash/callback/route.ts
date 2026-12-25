import { almash } from '@/server/almash-login';
import { tooMany } from '@/server/http';
import { allowed } from '@/server/session';

// The hub sends the browser back here with a one-time code (src/server/almash-login.ts).
export const dynamic = 'force-dynamic';
export async function GET(req: Request): Promise<Response> {
  return (await allowed('almash-callback', 20)) ? almash.callback(req) : tooMany();
}
