import { currentCustomer } from '@/server/session';
import { shopJobFile } from '@/server/fulfilment';

// A job's approved proof, artwork or mock-up, for a member of the job's shop, once the customer approved the artwork.
export const dynamic = 'force-dynamic';
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; which: string }> }) {
  const me = await currentCustomer();
  if (!me) return new Response('Not found', { status: 404 });
  const { id, which } = await params;
  return shopJobFile(me.id, id, which);
}
