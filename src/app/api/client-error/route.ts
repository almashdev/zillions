import { pageField } from '@almash/kit/track';
import { clientErrorKind, withPart } from '@almash/kit/client-error';
import { call } from '@/server/db';
import { env } from '@/server/env';
import { allowed } from '@/server/session';

// A page that crashed in the browser (src/app/error.tsx) reports here (0064; reference platform release 50, 4701 and 5052). Only a
// real crash of the site's own code is kept (kit clientErrorKind; network, stale build and translation noise are not),
// and it adds to the open To do of its error. No query string and no email address is kept; a body over 8 KB is dropped (the phone app sends a 4,000 character stack: only the part of the site that failed is kept). Always 204 for the visitor.
export const dynamic = 'force-dynamic';
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
export async function POST(req: Request): Promise<Response> {
  try {
    if (Number(req.headers.get('content-length') ?? 0) <= 8192 && (await allowed('client-error', 30, '1 hour'))) {
      const b = JSON.parse((await req.text()).slice(0, 8192)) as { path?: unknown; message?: unknown; digest?: unknown; stack?: unknown };
      const path = (pageField(b.path) ?? '/').replace(EMAIL, '[email]') || '/';
      const message = String(b.message ?? '').replace(EMAIL, '[email]').slice(0, 300);
      const stack = typeof b.stack === 'string' ? b.stack : null;
      const digest = typeof b.digest === 'string' ? b.digest.slice(0, 100) : undefined;
      if (message && clientErrorKind({ message, stack, origin: env.origin }) === 'crash') await call('site_error_log', { kind: 'crash', path, message: withPart(message, stack, env.origin), ...(digest ? { digest } : {}) });
    }
  } catch { /* never an error for the visitor */ }
  return new Response(null, { status: 204 });
}
