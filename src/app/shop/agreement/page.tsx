import { Card, PageHead } from "@/features/staff/kit";
import { Live } from "@/features/staff/Live";
import { NotMember } from "@/features/shop/NotMember";
import { feeWords } from "@/features/shop/terms";
import { currentShop } from "@/server/fulfilment";
import { shopAgreementAction } from "@/server/shop-actions";
import { dayClock, longDay } from "@/lib/clock";

export const metadata = { title: "Partner agreement" };
export const dynamic = "force-dynamic";

// The partner agreement: read and sign it electronically. It carries the shop's rates as they are today. A new version waits here with the
// day to sign by, and a change of fee with the day it starts.
export default async function ShopAgreement() {
  const { me, home } = await currentShop();
  if (!home) return <NotMember email={me?.email ?? ""} />;
  const signed = home.shop.agreement_signed_at, wait = home.agreement.waiting, was = home.agreement.signed;
  return (
    <>
      <Live topics={["fulfilment"]} />
      <PageHead title="Partner agreement" purpose="What we each do, how you are paid, quality and reprints, and how either side ends it." />
      {home.fees.changes.length > 0 && <div className="mb-6"><Card title="What changes" tone="next" testId="fee-changes"><ul className="font-body text-sm flex flex-col gap-2">{home.fees.changes.map((c) => <li key={c.what + c.starts_on}>{feeWords(c, longDay)}</li>)}</ul></Card></div>}
      <Card title={wait ? "A new version to sign" : signed ? "Signed" : "Ready to sign"} tone={signed && !wait ? undefined : "next"} testId="agreement">
        {wait && <div className="font-body mb-3 flex flex-col gap-2"><p><strong>{wait.late ? `It was due on ${longDay(wait.sign_by)}.` : `Please sign by ${longDay(wait.sign_by)}.`}</strong> {wait.why}</p><p>The new agreement starts on the day you sign. Until then the one you signed holds, and your jobs go on.</p></div>}
        {signed ? <p className="font-body mb-3">{wait ? "You signed the last one" : "Signed"} on {dayClock(signed).replace(/\.$/, "")}{was ? `, version ${was.version}` : ""}. {was?.document_id ? <a className="underline" href="/shop/agreement/copy" target="_blank" rel="noopener">See the signed copy</a> : "The signed copy is kept with your shop."}{wait ? "" : " Changed your rates? Sign again so the agreement shows them."}</p>
          : <p className="font-body mb-3">Check your rates in Profile and rates first: they are written into the agreement.</p>}
        <form action={shopAgreementAction}><button data-bm="sm" className="h-11 px-5 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-xs">{signed && !wait ? "Sign again" : "Read and sign"}</button></form>
      </Card>
    </>
  );
}
