import { spawnSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { checkPage, signInAs } from './helpers';

const DB = `${(process.env.ZIL_PGURL ?? '').replace(/\/[^/]*$/, '')}/${process.env.ZIL_E2E_DB ?? 'zillions_e2e'}`;
const sql = (q: string) => { const r = spawnSync('psql', ['-X', '-q', '-At', DB, '-c', q], { encoding: 'utf8' }); if (r.status !== 0) throw new Error(r.stderr); return r.stdout.trim(); };

// 0147: near the day printing must start, a proof nobody approved is on the board, on the order, in the To dos and on the customer's page.
test('a proof that waits near the print day is said to staff and to the customer', async ({ page }) => {
  const w = page.viewportSize()!.width;
  const [pid, color] = sql(`select id || '|' || (app.product_get(id::text) -> 'product' -> 'variants' -> 0 ->> 'color') from zil.products where sanmar_style = 'PC61'`).split('|');
  const [id, number, token] = sql(`select (o ->> 'id') || '|' || (o ->> 'number') || '|' || (o ->> 'token') from (select app.order_create(jsonb_build_object('name', 'Petra Example', 'email', 'petra-${w}-${Date.now()}@example.test', 'speed_tier', 'standard',
    'expected_from', current_date + 5, 'expected_to', current_date + 9, 'shipping_address', '{"line1":"3 Test Ave","city":"Ottawa","province":"ON","postal_code":"K1A 0B1"}'::jsonb,
    'items', jsonb_build_array(jsonb_build_object('product_id', '${pid}', 'color', '${color}', 'sizes', '{"M":24}'::jsonb, 'quantity', 24, 'print_method', 'screen_print', 'locations', '["front"]'::jsonb,
    'garment_unit_cents', 800, 'decoration_unit_cents', 450, 'unit_cents', 1250, 'setup_cents', 10000, 'line_total_cents', 40000)))) o) x`).split('|');
  sql(`update zil.orders set status = 'paid', paid_at = now() where id = '${id}'`);
  sql(`with d as (insert into app.document (kind, subject, storage_key, sha256, bytes, content_type, filename) values ('proof', 'order:${id}', 'proofs/2026/12/' || gen_random_uuid() || '.png', '${'5'.repeat(64)}', 100, 'image/png', 'proof.png') returning id) insert into zil.order_proofs (order_id, version, document_id, status, sent_at) select '${id}', 1, id, 'sent', now() - interval '2 days' from d`);
  sql(`select app.proofs_watch((date_trunc('day', now() at time zone 'America/Toronto') + interval '10 hours') at time zone 'America/Toronto')`);
  await page.goto(`/order/${token}`);
  await expect(page.getByRole('status').filter({ hasText: 'Your proof is ready.' })).toContainText('to keep your delivery date.');
  await checkPage(page, 'the order of a waiting proof');
  await page.screenshot({ path: `/tmp/shots/zillions/customer-${w}.png` });
  await signInAs(page, 'sales');
  await expect(page.getByText(`Get the proof approved: ${number}`).first()).toBeVisible();
  await page.screenshot({ path: `/tmp/shots/zillions/today-${w}.png` });
  await page.goto('/staff/orders?view=board');
  const card = page.locator('.zil-board__card').filter({ hasText: number! });
  await expect(card).toContainText('Print by');
  await checkPage(page, 'the board'); await card.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `/tmp/shots/zillions/board-${w}.png` });
  await page.goto(`/staff/orders/${id}`);
  await expect(page.locator('#proofs')).toContainText('To keep the delivery date, printing must start by');
  await page.locator('#proofs').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `/tmp/shots/zillions/order-${w}.png` });
  await page.goto('/staff');
  await page.locator('li,div').filter({ hasText: `Get the proof approved: ${number}` }).last().locator('xpath=ancestor-or-self::*[.//button[normalize-space()="Done"]][1]').getByRole('button', { name: 'Done' }).first().click();
  await expect.poll(() => sql(`select count(*) from app.todo where source like 'watch:proof:${id}%' and done_at is null`)).toBe('0');
});
