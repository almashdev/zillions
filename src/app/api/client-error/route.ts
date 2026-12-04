import { clientErrorKind } from '@almash/kit/client-error';
import { call } from '@/server/db';
import { env } from '@/server/env';
import { allowed } from '@/server/session';

// A page that crashed in the browser (src/app/error.tsx) reports here (0064; reference platform release 50, 4701 and 5052). Only a
// real crash of the site's own code is kept (kit clientErrorKind; network, stale build and translation noise are not),
// and it adds to the open To do of its error. No query string and no email address is kept. Always 204 for the visitor.
export const dynamic = 'force-dynamic';
export async function POST(req: Request): Promise<Response> {
  try {
    if (await allowed('client-error', 30, '1 hour')) {
      const b = (await req.json()) as { path?: unknown; message?: unknown; digest?: unknown };
      const path = String(b.path ?? '/').split(/[?#]/)[0]!.slice(0, 300) || '/';
      const message = String(b.message ?? '').replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]').slice(0, 300);
      const digest = typeof b.digest === 'string' ? b.digest.slice(0, 100) : undefined;
      if (message && clientErrorKind({ message, origin: env.origin }) === 'crash') await call('site_error_log', { kind: 'crash', path, message, ...(digest ? { digest } : {}) });
    }
  } catch { /* never an error for the visitor */ }
  return new Response(null, { status: 204 });
}
