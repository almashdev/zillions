import { NextResponse } from 'next/server';
import { freshProofLink } from '@/server/proofs';
import { allowed } from '@/server/session';
import { tooMany } from '@/server/http';
import { siteOrigin } from '@/server/tenant';

// "Review the proof" on the order page: a fresh sign link for the open proof, then the sign page.
export async function POST(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  if (!/^[0-9a-f]{48}$/.test(token)) return new Response('Not found', { status: 404 });
  if (!(await allowed('proof_link', 10, '10 minutes'))) return tooMany();
  const t = await freshProofLink(token).catch(() => null);
  return NextResponse.redirect((await siteOrigin(req)) + (t ? `/sign/${t}` : `/order/${token}`), 303);
}
