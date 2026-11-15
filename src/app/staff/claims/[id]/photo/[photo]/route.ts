import { currentStaff, door } from '@/server/session';
import { serveStored } from '@/server/storage';

// A photo a customer sent with a problem report, for staff (read through the door, so a suspended person gets nothing).
export const dynamic = 'force-dynamic';
export async function GET(_req: Request, { params }: { params: Promise<{ photo: string }> }) {
  const staff = await currentStaff();
  const { photo } = await params;
  if (!staff || !/^[0-9a-f-]{36}$/.test(photo)) return new Response('Not found', { status: 404 });
  try { return serveStored(await door<{ storage_key: string; content_type: string; filename: string } | null>(staff, 'staff_read', 'claim_photo', { id: photo })); }
  catch { return new Response('Not found', { status: 404 }); }
}
