import { currentCustomer } from '@/server/session';
import { qcPhotoFile } from '@/server/fulfilment';

// A quality check photo of one of the shop's jobs, for a member of that shop only.
export const dynamic = 'force-dynamic';
export async function GET(_req: Request, { params }: { params: Promise<{ photo: string }> }) {
  const me = await currentCustomer();
  if (!me) return new Response('Not found', { status: 404 });
  return qcPhotoFile((await params).photo, me.id);
}
