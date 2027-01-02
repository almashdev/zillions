import Link from "next/link";
import { notFound } from "next/navigation";
import { CONSENT_TEXT } from "@almash/kit/esign";
import { AgreementBlocks } from "@/features/shop/AgreementBlocks";
import { SignAgreement } from "@/features/shop/SignAgreement";
import { signFacts } from "@/server/proofs";

export const metadata = { title: "Sign the partner agreement" };
export const dynamic = "force-dynamic";

// The agreement text rebuilt from the stored version and checked against its key, then signed by typing a name.
export default async function SignShopAgreement({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const f = await signFacts(token).catch(() => null);
  if (!f || !f.subject.startsWith("print_shop:")) notFound();
  return (
    <div className="max-w-3xl">
      <h1 className="font-display text-4xl tracking-widest mb-6">{f.agreement.title}</h1>
      <AgreementBlocks blocks={f.blocks} />
      {f.status === "open" ? <SignAgreement token={token} content={f.content_sha256} signer={f.signer_name} consentText={CONSENT_TEXT} />
        : <p className="font-body text-lg" role="status">{f.status === "signed" ? "This agreement is signed. Thank you." : "This link is closed. Open Agreement in the portal for a new one."}</p>}
      <p className="font-body text-sm mt-8"><Link href="/shop" className="underline">Back to your jobs</Link></p>
    </div>
  );
}
