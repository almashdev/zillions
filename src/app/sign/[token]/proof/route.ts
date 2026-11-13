import { proofForSign } from '@/server/proofs';
import { serveStored } from '@/server/storage';

// The proof file beside the approval text, by the sign link's token.
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const p = await proofForSign((await ctx.params).token).catch(() => null);
  return serveStored(p);
}
