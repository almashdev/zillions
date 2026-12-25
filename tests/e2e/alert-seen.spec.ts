import { spawnSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { signInAs } from './helpers';

// REQ-112: a number goes away once the thing is opened. An alert is its person's own; a live chat is everybody's.
const DB = `${(process.env.ZIL_PGURL ?? '').replace(/\/[^/]*$/, '')}/${process.env.ZIL_E2E_DB ?? 'zillions_e2e'}`;
const sql = (q: string) => { const r = spawnSync('psql', ['-X', '-q', '-At', DB, '-c', q], { encoding: 'utf8' }); if (r.status !== 0) throw new Error(r.stderr); return r.stdout.trim(); };

test('opening its page or its card reads an alert, and an opened chat is read for everybody', async ({ page }) => {
  test.setTimeout(90_000);
  await signInAs(page, 'support');
  await signInAs(page, 'sales');
  const who = (role: string) => sql(`select id from app.staff where role = '${role}' and active order by last_seen_at desc nulls last limit 1`);
  const me = who('sales'), other = who('support'), run = `seen${Date.now()}`;
  const open = (id: string, code: string) => sql(`select count(*) from app.alert where staff_id = '${id}' and code = '${code}' and read_at is null`);
  for (const id of [me, other]) sql(`insert into app.alert (staff_id, code, tier, title, url, grp) values ('${id}', '${run}a', 'normal', '${run} page', '/staff/quotes', 'test'), ('${id}', '${run}b', 'normal', '${run} card', '/staff/customers', 'test')`);

  await page.goto('/staff/alerts');
  await expect(page.getByRole('link', { name: `${run} page` })).toBeVisible();
  expect(open(me, `${run}a`), 'the list itself reads nothing').toBe('1');
  await page.goto('/staff/quotes');
  await page.waitForTimeout(400);
  expect(open(me, `${run}a`), 'nothing is read, so nothing is drawn again, while the page still starts: a file chosen then stays').toBe('1');
  await expect.poll(() => open(me, `${run}a`)).toBe('0');
  expect(open(me, `${run}b`)).toBe('1');
  await page.goto('/staff/alerts', { waitUntil: 'networkidle' });
  await expect(page.getByRole('link', { name: `${run} page` })).toHaveCount(0);
  await page.getByRole('link', { name: `${run} card` }).click();
  await expect(page).toHaveURL(/\/staff\/customers/);
  await expect.poll(() => open(me, `${run}b`)).toBe('0');
  expect([open(other, `${run}a`), open(other, `${run}b`)], 'a colleague still has theirs').toEqual(['1', '1']);

  const token = sql(`select app.chat_open(jsonb_build_object('vid', gen_random_uuid(), 'page', '/')) ->> 'token'`);
  sql(`select app.chat_visitor_message('${token}', 'May I speak with a person?')`); sql(`select app.chat_handoff('${token}', 'asked for a person')`);
  const chat = sql(`select id from app.chat_conversation where token = '${token}'`);
  const waits = () => sql(`select count(*) from app.alert where code = 'chat_waiting' and url like '%${chat}%' and read_at is null and staff_id in ('${me}', '${other}')`);
  expect(waits()).toBe('2');
  await page.goto('/staff/chat');
  await page.getByRole('button', { name: new RegExp(`LC-${sql(`select number from app.chat_conversation where id = '${chat}'`)}\\b`) }).click();
  await expect.poll(waits).toBe('0');
  sql(`select app.chat_visitor_message('${token}', 'Are you there?')`);
  expect(waits(), 'the visitor writes again before an answer').not.toBe('0');
});
