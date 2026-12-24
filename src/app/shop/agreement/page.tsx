import { Card, PageHead } from "@/features/staff/kit";
import { NotMember } from "@/features/shop/NotMember";
import { currentShop } from "@/server/fulfilment";
import { shopAgreementAction } from "@/server/shop-actions";
import { dayClock } from "@/lib/clock";

export const metadata = { title: "Partner agreement" };
export const dynamic = "force-dynamic";

// The partner agreement: read and sign it electronically. It carries the shop's rates as they are today.
export default async function ShopAgreement() {
  const { me, home } = await currentShop();
  if (!home) return <NotMember email={me?.email ?? ""} />;
  const signed = home.shop.agreement_signed_at;
  return (
    <>
      <PageHead title="Partner agreement" purpose="What we each do, how you are paid, quality and reprints, and how either side ends it." />
      <Card title={signed ? "Signed" : "Ready to sign"} tone={signed ? undefined : "next"}>
        {signed ? <p className="font-body mb-3">Signed on {dayClock(signed).replace(/\.$/, "")}. The signed copy with its certificate is kept with your shop. Changed your rates? Sign again so the agreement shows them.</p>
          : <p className="font-body mb-3">Check your rates in Profile and rates first: they are written into the agreement.</p>}
        <form action={shopAgreementAction}><button data-bm="sm" className="h-11 px-5 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-xs">{signed ? "Sign again" : "Read and sign"}</button></form>
      </Card>
    </>
  );
}
