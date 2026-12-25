import 'server-only';
import { createLeadsRoute, leadOp, type LeadsDeps } from '@almash/kit/leads/server';
import { call } from './db';
import { env } from './env';
import { allowed, callerKey, currentCustomer, currentStaff } from './session';
import { currentTenant } from './tenant';

// A form left unfinished (REQ-045): the contact typed into it, kept by the site's /api/lead/typed and the app's /shop/typed.
// Only on Zillions' own site: a form in a print shop's store is that shop's.
const rpc: LeadsDeps['rpc'] = async <T,>(name: Parameters<LeadsDeps['rpc']>[0], p: Record<string, unknown>) =>
  (name === 'lead_typed' || name === 'lead_form_done' || name === 'lead_forget') && (await currentTenant())?.is_platform ? call<T>(name, p) : (null as T);   // Zillions has no phone box
const deps: LeadsDeps = {
  rpc, forms: { quote: { finish: false }, contact: { finish: false }, checkout: { finish: false }, partner: { finish: false }, print_shop: { finish: false } },
  visitor: callerKey, limit: (action, max, window) => allowed(action, max, window), allowHeadless: !env.isProduction,
  account: async () => (await currentCustomer())?.id ?? null, staff: async () => !!(await currentStaff())
};
export const unsentRoute = createLeadsRoute(deps);
export const unsentFromApp = (b: Record<string, unknown>) => leadOp({ ...deps, account: async () => null, staff: undefined }, b);
