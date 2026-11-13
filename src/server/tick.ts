import 'server-only';
import { tick, type Job } from '@almash/kit/platform';
import { call, clearCache } from './db';
import { renderEmailJobs, sendOutbox } from './email';

async function exchangeRate(): Promise<void> {
  const r = await fetch('https://open.er-api.com/v6/latest/CAD', { signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error(`rate ${r.status}`);
  const usd = ((await r.json()) as { rates?: { USD?: number } }).rates?.USD;
  if (typeof usd !== 'number' || usd < 0.3 || usd > 1.5) throw new Error('rate out of range');
  await call('currency_rate_set', usd);
  clearCache('settings_public');
}

// The minute tick (kit platform): every outside call and every timed rule runs from here, one after another; one job
// failing never stops the next, and a failure is recorded and emailed to staff once a day (app.job_ran).
export const JOBS: Job[] = [
  { name: 'email_render', every: 1, run: () => renderEmailJobs() },
  { name: 'outbox', every: 1, run: () => sendOutbox() },
  { name: 'leads_unassigned', every: 1, run: () => call('leads_unassigned_alert') },
  { name: 'orders_unpaid', every: 10, run: () => call('orders_unpaid_remind') },
  { name: 'site_watch', every: 5, run: () => call('site_watch') },
  { name: 'exchange_rate', every: 60, run: exchangeRate },
  { name: 'daily', dailyAt: '03:30', run: () => call('daily_purge') }
];

export async function runTick(now = new Date(), only?: string) {
  const jobs = only ? JOBS.filter((j) => j.name === only).map((j) => ({ ...j, every: 1, dailyAt: undefined })) : JOBS;
  const out = await tick(jobs, now, -300);
  for (const r of out) await call('job_ran', r.name, r.ok, r.ms, r.error ?? null).catch(() => {});
  return out;
}
