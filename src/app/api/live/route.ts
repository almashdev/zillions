import { call } from '@/server/db';
import { currentStaff } from '@/server/session';
import { json, refuse } from '@/server/http';

// Live updates by polling (kit live): staff screens send nothing and get the version of every topic; a screen refetches
// only when a topic it shows has moved.
export async function GET() {
  if (!(await currentStaff())) return refuse('Sign in to continue.', 401);
  return json(await call('live_versions'));
}
