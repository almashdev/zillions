import { internalHandler } from '@/server/internal';

export const dynamic = 'force-dynamic';
const run = (req: Request) => internalHandler()(req);
export { run as GET, run as POST };
