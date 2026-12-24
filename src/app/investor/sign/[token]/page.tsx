import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CONSENT_TEXT } from "@almash/kit/esign";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { SignAgreement } from "@/features/shop/SignAgreement";
import { privateMeta } from "@/lib/pages";
import { signFacts } from "@/server/proofs";

export const metadata: Metadata = privateMeta("Sign your investment agreement");
export const dynamic = "force-dynamic";

// The investment agreement rebuilt from the stored version and checked against its key, then signed by typing a name.
export default async function SignInvestment({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const f = await signFacts(token).catch(() => null);
  if (!f || !f.subject.startsWith("investment:")) notFound();
  return (
    <StorefrontLayout>
      <div className="max-w-3xl mx-auto px-4 py-10">
        <h1 className="font-display text-4xl tracking-widest mb-6">{f.agreement.title}</h1>
        <article className="font-body mb-8 flex flex-col gap-3 bg-white border border-brand-grey-dark p-5">
          {f.blocks.filter((b) => b.t !== "title").map((b, i) => b.t === "h" ? <h2 key={i} className="text-2xl mt-2">{b.text}</h2> : b.t === "li" ? <p key={i} className="pl-4 border-l-4 border-brand-red break-words">{b.text}</p> : <p key={i} className="break-words">{b.text}</p>)}
        </article>
        {f.status === "open" ? <SignAgreement token={token} content={f.content_sha256} signer={f.signer_name} consentText={CONSENT_TEXT} doneText="Signed. Thank you. We email you a confirmation, and your investor page shows the investment once the money arrives." />
          : <p className="font-body text-lg" role="status">{f.status === "signed" ? "This agreement is signed. Thank you." : "This link is closed. Ask your Zillions contact for a new one."}</p>}
      </div>
    </StorefrontLayout>
  );
}
