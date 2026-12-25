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
