import 'server-only';
import { queueEmail } from '../email';
import { openRoles } from '../careers';
import { allowed, hubCall } from '../session';
import { APPLY_PER_HOUR, checkApply, readApply } from '@/features/mobile/careers-contract';
import { attestGate } from '../attest';
import { ATTEST_REFUSED } from '@/features/mobile/attest-contract';
import { fail, ok, readRaw } from './respond';

// POST /careers/apply: the central application of almash.ca (site/src/features/careers/actions.ts) for a Zillions role,
// sent from the app. This server signs it to the Almash hub with its own key; the hub's hiring pipeline holds the
// candidate and no applicant data is kept here. The app has no bot check: the limits are 5 an hour per address here and
// the hub's one open application per email and role and three a day per email. The app also proves it is the real app on a
// real device (x-attest, kit attest, REQ-094): the `attest` setting says off, log (record only, the default) or enforce.
const SAVE_FAILED = 'We could not save your application just now. Nothing was lost on this page: try again in a minute.';

export async function careersApply(req: Request): Promise<Response> {
  const raw = await readRaw(req, 16 * 1024);
  const v = readApply(raw ? JSON.parse(raw) : {});
  const { roles } = await openRoles();
  const role = roles.find((r) => r.id === v.role);
  if (!role) return fail('not_found', 'This role is no longer open. See the other open roles on the careers page.', 404);
  const c = checkApply(v, role.applicantCountries);
  if (!c.ok) return fail('bad_request', c.problems.join(' '), 422);
  if (!(await allowed('apply', APPLY_PER_HOUR, '1 hour'))) return fail('rate', 'That is a lot of applications in a short time. Try again in an hour.', 429);
  const attest = await attestGate(req, raw, 'careers_apply');
  if (!attest.allow) return fail('refused', ATTEST_REFUSED, 403);
  const { clean } = c;
  let r: Awaited<ReturnType<typeof hubCall>>;
  try {
    r = await hubCall('/internal/v1/careers/apply', { role: role.id, name: clean.name, email: clean.email, phone: clean.phone, country: clean.country,
      answers: { experience: clean.experience, about: clean.about }, source: 'zillions app' });
  } catch { return fail('refused', SAVE_FAILED, 502); }
  if (r.status === 422 || r.status === 409 || r.status === 429) return fail(r.status === 429 ? 'rate' : 'refused', r.message ?? SAVE_FAILED, r.status === 409 ? 409 : r.status);
  if (r.status < 200 || r.status > 299) return fail('refused', SAVE_FAILED, 502);
  const duplicate = ((r.body as { data?: { duplicate?: unknown } } | null)?.data?.duplicate) === true;
  if (!duplicate && clean.email) await queueEmail('applicant_application_received', clean.email, { first_name: clean.name.split(/\s+/)[0], role: role.title }).catch((e) => console.error('[careers] application email not queued', (e as Error).message));
  return ok({ applied: true });
}
