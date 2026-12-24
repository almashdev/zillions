import { CartProblem } from '@/server/checkout';
import { sizesDo } from '@/server/sizes';
import { allowed } from '@/server/session';
import { currentTenant } from '@/server/tenant';
import { body, dbRefusal, json, refuse, tooMany } from '@/server/http';

// Team size lists (src/server/sizes.ts): make, view and answer for the team link; manage, close, open, last_day, remove, add and
// use for the organizer's private link. A whole team can sit behind one office address, so the answer limit is wide.
export async function POST(req: Request, { params }: { params: Promise<{ what: string }> }) {
  const { what } = await params;
  if (!(await (what === 'make' ? allowed('sizes_make', 20, '1 hour') : allowed('sizes', 300, '10 minutes')))) return tooMany();
  const b = await body(req, 30_000);
  if (!b) return refuse('This could not be read. Reload the page.');
  try { const r = await sizesDo(what, b, (await currentTenant())?.id); return json(r, r.ok ? 200 : 400); } catch (e) { return e instanceof CartProblem ? refuse(e.message) : dbRefusal(e); }
}
