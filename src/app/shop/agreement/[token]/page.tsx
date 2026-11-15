import Link from "next/link";
import { notFound } from "next/navigation";
import { CONSENT_TEXT } from "@almash/kit/esign";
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
      <article className="font-body mb-8 flex flex-col gap-3 bg-white border border-brand-grey-dark p-5">
        {f.blocks.filter((b) => b.t !== "title").map((b, i) => b.t === "h" ? <h2 key={i} className="text-2xl mt-2">{b.text}</h2> : b.t === "li" ? <p key={i} className="pl-4 border-l-4 border-brand-red break-words">{b.text}</p> : <p key={i} className="break-words">{b.text}</p>)}
      </article>
      {f.status === "open" ? <SignAgreement token={token} content={f.content_sha256} signer={f.signer_name} consentText={CONSENT_TEXT} />
        : <p className="font-body text-lg" role="status">{f.status === "signed" ? "This agreement is signed. Thank you." : "This link is closed. Open Agreement in the portal for a new one."}</p>}
      <p className="font-body text-sm mt-8"><Link href="/shop" className="underline">Back to your jobs</Link></p>
    </div>
  );
}
