import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CONSENT_TEXT } from "@almash/kit/esign";
import { SignProof } from "@/features/proofs/SignProof";
import { PlainLayout } from "@/features/layout/PlainLayout";
import { forStore } from "@/server/store-meta";
import { proofForSign, signFacts } from "@/server/proofs";

export function generateMetadata(): Promise<Metadata> { return forStore({ title: "Approve your proof", robots: { index: false, follow: false } }); }
export const dynamic = "force-dynamic";

const CLOSED: Record<string, string> = {
  signed: "This proof is approved and signed. Thank you.",
  declined: "You asked for changes to this proof. We will send a new one.",
  expired: "This link has expired. Open your order page to get a new one.",
  void: "This link was replaced by a newer one. Open your order page or the latest email from us."
};

// The artwork approval for one proof, opened by the link in the email (or made fresh from the order page). The text is
// rebuilt from the stored version and checked against the key it was sent with before it is shown for signing.
export default async function SignPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [facts, proof] = await Promise.all([signFacts(token).catch(() => null), proofForSign(token).catch(() => null)]);
  if (!facts || !proof) notFound();
  const image = proof.content_type === "image/png" || proof.content_type === "image/jpeg";
  return (
    <PlainLayout><div className="max-w-3xl mx-auto px-4 py-10">
      <p className="label-red mb-1">Order {proof.order_number}</p>
      <h1 className="font-display text-5xl tracking-widest mb-6">Proof {proof.version}</h1>
      <figure className="mb-6 border border-brand-grey-dark bg-white p-3">
        {image
          ? <img src={`/sign/${token}/proof`} alt={`Artwork proof ${proof.version} for order ${proof.order_number}`} className="w-full h-auto" />
          : <p className="font-body p-4"><a href={`/sign/${token}/proof`} className="underline text-brand-red" target="_blank" rel="noopener">Open proof {proof.version} (PDF)</a></p>}
        {proof.note && <figcaption className="font-body text-sm mt-3 whitespace-pre-line">{proof.note}</figcaption>}
      </figure>
      <article className="font-body mb-8 flex flex-col gap-3">
        {facts.blocks.filter((b) => b.t !== "title").map((b, i) => b.t === "h" ? <h2 key={i} className="text-2xl mt-2">{b.text}</h2> : b.t === "li" ? <p key={i} className="pl-4 border-l-4 border-brand-red break-words">{b.text}</p> : <p key={i} className="break-words">{b.text}</p>)}
      </article>
      {facts.status === "open"
        ? <SignProof token={token} content={facts.content_sha256} signer={facts.signer_name} consentText={CONSENT_TEXT} />
        : <p className="font-body text-lg" role="status">{CLOSED[facts.status] ?? "This link is closed."}</p>}
      <p className="font-body text-sm mt-8"><Link href={`/order/${proof.order_token}`} className="underline">Your order page</Link></p>
    </div></PlainLayout>
  );
}
