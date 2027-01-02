// The Follow-ups page of the site and the app (0237): who waits, in which group, and the email each of them would get.
import { TEMPLATES } from '../../../emails/templates';

export interface FollowUp { kind: string; ref: string; name: string; email: string | null; since: string; about: string | null; number: string | null; url: string; skip: string | null; vars: Record<string, unknown> }
export interface FollowUps { day: boolean; rows: FollowUp[];
  /** How many wait beside these rows: the database gives the newest 200. */ more: number }
export const GROUPS: ReadonlyArray<readonly [kind: string, title: string, what: string]> = [
  ['waiting', 'Waiting for an answer', 'They wrote to us and nobody answered yet. This email says that we have their message. You still answer them yourself.'],
  ['quote_over', 'Quote ended', 'Their quote ended in the last 30 days. This email asks if they still want it.'],
  ['quote_open', 'Quote not answered', 'They have a quote for two days or more. This email asks if anything is unclear.'],
  ['not_reached', 'Called and not reached', 'We called and nobody picked up. This email asks for a good time.']
];
/** At most this many in one press; the database says the same. */
export const MOST = 50;
export const NIGHT = 'These emails go out between 8 in the morning and 8 in the evening, Toronto time.';
export const groupOf = (kind: string | null | undefined) => GROUPS.find(([k]) => k === kind) ?? null;
export const moreWords = (v: FollowUps) => (v.more > 0 ? `The newest ${v.rows.length} are here. ${v.more === 1 ? '1 more waits and comes' : `${v.more} more wait and come`} up when these are dealt with.` : null);
/** Who can get the email, at most 50, without the ones who were left out. */
export const canGet = (v: FollowUps, kind: string): FollowUp[] => v.rows.filter((r) => r.kind === kind && !r.skip).slice(0, MOST);
/** The email as this person reads it. */
export function emailTo(r: FollowUp, origin: string): { subject: string; lines: string[] } {
  const c = TEMPLATES.customer_follow_up!.build(r.vars, { origin });
  return { subject: c.subject, lines: c.blocks.flatMap((b) => (b.items ? b.items.map((x) => `\u2022 ${x}`) : [b.kind === 'button' ? `[${b.text}]` : b.text ?? ''])) };
}
