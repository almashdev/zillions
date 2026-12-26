import 'server-only';
import { call } from './db';

/** A failure in work that goes on after the minute tick answered: recorded and emailed to staff once a day, like every other job. */
export async function jobFailed(name: string, e: unknown): Promise<void> {
  const text = (e instanceof Error ? e.message : String(e)).replace(/\S+@\S+/g, '(address)').replace(/\s+/g, ' ').slice(0, 200);
  await call('job_ran', name, false, 0, text).catch(() => { console.error(`job ${name} failed and the failure could not be recorded`); });
}
