import 'server-only';
import { createBugReportRoute } from '@almash/kit/bug-report/route';
import type { Rpc } from '@almash/kit/uploads/server';
import type { AppFunction } from '@/lib/db/types';
import { SCHEMA_MARKER } from '@/lib/schema-marker';
import { call, callNamed, type Arg } from './db';
import type { Staff } from './session';
import { files, roomForFiles } from './storage';

// Report a bug (0060; kit bug-report): the website's button and the phone app's form come here. Pictures are private, under
// bug-reports/<id>/ with a name made here; the report is made once for the key the device sent. The database counts 20 a day.
const rpc: Rpc = <T,>(fn: string, args: Record<string, unknown>) => callNamed<T>(fn as AppFunction, args as Record<string, Arg>);
export const bugReport = (req: Request, who: Pick<Staff, 'id'> | null): Promise<Response> => createBugReportRoute<Pick<Staff, 'id'>>({
  staff: async () => who, origin: `https://${req.headers.get('host') ?? 'zillions.ink'}`, portals: ['staff'], schema: SCHEMA_MARKER, rpc,
  put: (path, bytes, mime) => files().put(path, bytes, mime), drop: (path) => files().delete(path),
  room: async (w) => (await call<boolean>('rate_check', `bug_shot:${w.id}`, 60, '1 hour').catch(() => false)) && (await roomForFiles()),
  create: async (w, report) => ({ ok: true, number: (await call<{ number: string }>('bug_report_create', w.id, { ...report, portal: 'staff' } as unknown as Arg)).number })
})(req);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const H = { 'cache-control': 'private, no-store' };
/** One picture of a report, for its reporter or an Admin, on the site and in the app: the database decides who may read the report. Never cached. */
export async function bugPicture(staff: Pick<Staff, 'id'>, id: string, n: number): Promise<Response> {
  if (!UUID.test(id) || !Number.isInteger(n) || n < 0 || n > 5) return new Response('Unknown picture.', { status: 400, headers: H });
  const b = await call<{ screenshots?: Array<{ path: string; mime: string }> } | null>('bug_reports_read', staff.id, { id }).catch(() => null);
  const shot = b?.screenshots?.[n];
  const got = shot && /^bug-reports\//.test(shot.path) ? await files().get(shot.path) : null;
  if (!shot || !got) return new Response('No such picture.', { status: 404, headers: H });
  return new Response(Buffer.from(got.body), { headers: { 'content-type': ['image/png', 'image/jpeg', 'image/webp'].includes(shot.mime) ? shot.mime : 'application/octet-stream', ...H,
    'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox" } });
}
