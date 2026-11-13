import { currentCustomer } from '@/server/session';
import { json } from '@/server/http';

export async function GET() {
  const c = await currentCustomer().catch(() => null);
  return json({ signedIn: !!c, name: c?.name ?? null });
}
