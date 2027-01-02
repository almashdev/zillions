import { spawnSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { checkPage, signInAs } from './helpers';

const DB = `${(process.env.ZIL_PGURL ?? '').replace(/\/[^/]*$/, '')}/${process.env.ZIL_E2E_DB ?? 'zillions_e2e'}`;
const sql = (q: string) => { const r = spawnSync('psql', ['-X', '-q', '-At', DB, '-c', q], { encoding: 'utf8' }); if (r.status !== 0) throw new Error(r.stderr); return r.stdout.trim(); };

// 0163 (REQ-112): the tools above a staff list, the sort kept for the person, and Today's late and unpaid numbers equal to their lists.
test.beforeAll(() => {
  // on the hour: a lead received at 6:01 is found by "01" too, and the search below would show every row
  sql(`insert into app.lead (id, kind, name, email, status, created_at) select md5('list-lead' || n)::uuid, case when n % 3 = 0 then 'quote' else 'contact' end, 'Listed Person ' || lpad(n::text, 2, '0'), 'list' || n || '@example.test', 'won', date_trunc('hour', now()) - n * interval '1 day' from generate_series(1, 70) n on conflict do nothing`);
  sql(`insert into zil.customers (id, email, name) values (md5('list-cust')::uuid, 'list-cust@example.test', 'Lena List') on conflict do nothing`);
  sql(`insert into zil.orders (id, number, token, tenant_id, customer_id, customer_name, shipping_address, province, subtotal_cents, shipping_cents, tax_cents, total_cents, status, paid_cents, paid_at, expected_to)
    select md5('list-o' || n)::uuid, 'ZLIST-' || n, md5('list-o' || n), (select id from zil.tenants where is_zillions), md5('list-cust')::uuid, 'Lena List', '{"postal_code":"K1A 0B1","province":"ON"}', 'ON', 5000, 0, 0, 5000,
      case when n <= 9 then 'paid' else 'new' end, case when n <= 9 then 5000 else 2000 end, case when n <= 9 then now() end, current_date - 3 from generate_series(1, 11) n on conflict do nothing`);
});

test('a staff list is filtered and sorted, and the sort is there on the next visit', async ({ page }) => {
  await signInAs(page, 'admin');
  await page.goto('/staff/leads?status=won');
  const list = page.locator('[data-list="leads"]'), rows = list.locator('tbody tr:visible');
  await expect(rows).toHaveCount(50);
  await expect(list.getByTestId('list-sort')).toHaveValue('newest');
  await checkPage(page, 'leads with the list tools');
  // two rows ticked, one filtered away: only the one on the screen counts
  await page.getByLabel('Choose Listed Person 01').check(); await page.getByLabel('Choose Listed Person 02').check();
  await expect(page.locator('.zil-bulk')).toContainText('2 leads');
  await list.getByTestId('list-find').fill('person 01');
  await expect(rows).toHaveCount(1);
  await expect(page.locator('.zil-bulk')).toContainText('1 lead');
  await list.getByTestId('list-clear').click();
  await list.getByTestId('list-more').click();
  expect(await rows.count()).toBeGreaterThanOrEqual(70);
  await list.getByTestId('list-filter').first().selectOption({ index: 1 });
  await expect(list.getByTestId('list-count')).toContainText(' of ');
  await page.reload();
  await expect(list.getByTestId('list-count')).toContainText(' of ');
  await list.getByTestId('list-clear').click();
  const saved = page.waitForResponse((r) => r.url().endsWith('/api/list-sort'));
  await list.getByTestId('list-sort').selectOption('oldest');
  expect((await saved).status()).toBe(204);
  await expect(rows.first()).toContainText('Listed Person 70');
  await page.reload();
  await expect(list.getByTestId('list-sort')).toHaveValue('oldest');
  await expect(rows.first()).toContainText('Listed Person 70');
  await list.getByTestId('list-sort').selectOption('newest');
});

test('late and unpaid orders on Today open exactly those orders', async ({ page }) => {
  await signInAs(page, 'support');
  for (const [name, word] of [['Late orders', 'Was due'], ['Unpaid orders', 'Owing']] as const) {
    await page.goto('/staff');
    const tile = page.getByTestId('queues').getByRole('link', { name }), n = Number((await tile.locator('.today-tile__value').innerText()).trim());
    expect(n).toBeGreaterThan(0);
    await tile.click();
    await expect(page.getByTestId('orders').locator('tbody tr')).toHaveCount(Math.min(n, 60));
    await expect(page.getByTestId('orders').locator('tbody tr').first()).toContainText(word);
    await checkPage(page, name);
  }
});

test('nobody signed in keeps no sort', async ({ request }) => {
  expect((await request.post('/api/list-sort', { headers: { 'content-type': 'application/json' }, data: { list: 'leads', sort: 'az' } })).status()).toBe(401);
});
