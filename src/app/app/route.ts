import { appPathOf } from '@/lib/native/shell';
import { env } from '@/server/env';
import { currentCustomer, currentStaff } from '@/server/session';

// Where the store app opens (apps/zillions/capacitor.config.ts opens https://zillions.ink/app): a signed-in customer
// goes to their orders, staff to the staff portal, anyone else to the home page. `?to=` (a path of this site only)
// opens a tapped alert's page. One app for every role.
export const dynamic = 'force-dynamic';
export async function GET(req: Request): Promise<Response> {
  const to = appPathOf(new URL(req.url).searchParams.get('to'));
  let where = to && to !== '/app' && !to.startsWith('/app?') ? to : null;
  if (!where) {
    const customer = await currentCustomer().catch(() => null);
    const staff = customer ? null : await currentStaff().catch(() => null);
    where = customer ? '/account/orders' : staff ? '/staff' : '/';
  }
  return new Response(null, { status: 303, headers: { location: `${env.origin}${where}`, 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}
