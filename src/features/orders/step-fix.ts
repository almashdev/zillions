import { JOB_STATUS } from '@/features/shop/labels';
import { STATUS_LABEL } from './OrderSummary';
// Put a step right (db/migrations/0240_step_fix.sql): the choices and the words of the team's pages and the app's desks.
const ORDER = ['paid', 'in_production', 'shipped', 'delivered'], JOB = ['blanks_ordered', 'blanks_shipped', 'blanks_received', 'printing', 'printed', 'shipped', 'delivered'];
export const STEP_FIX = { title: 'Put a step right', button: 'Save without telling anyone', hint: 'Take a step back, set one without the usual message, or correct its day. Nobody gets an email. Your reason stays in the history.',
  day: 'On which day (empty: now)', why: 'Why (staff read it)', jobs: 'Shipped and delivered follow the print jobs. Put those right on the job.' } as const;
const choices = (all: string[], now: string, words: Record<string, string>): Array<[string, string]> => all.map((s) => [s, s === now ? `${words[s] ?? s} (now): only the day` : words[s] ?? s]);
/** The steps an order can be put on. With print jobs, those lead shipped and delivered. */
export const orderSteps = (status: string, jobs: Array<{ status: string }>): Array<[string, string]> => {
  const led = jobs.some((j) => !['cancelled', 'unrouted'].includes(j.status)), all = led ? ORDER.slice(0, 2) : ORDER;
  return ORDER.includes(status) && !(led && ['shipped', 'delivered'].includes(status)) ? choices(all, status, STATUS_LABEL).filter(([s]) => !(s === 'paid' && status === 'paid')) : [];
};
export const jobSteps = (status: string): Array<[string, string]> => (status === 'routed' || JOB.includes(status) ? choices(JOB, status, JOB_STATUS) : []);
