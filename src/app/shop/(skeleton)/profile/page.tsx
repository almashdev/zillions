import { PageHead } from "@/features/staff/kit";
import { NotMember } from "@/features/shop/NotMember";
import { ShopForm } from "@/features/shop/ShopForm";
import { currentShop } from "@/server/fulfilment";
import { shopProfileAction } from "@/server/shop-actions";

export const metadata = { title: "Profile and rates" };
export const dynamic = "force-dynamic";

// The shop's own profile: the address blanks are delivered to, methods and rates, capacity and the provinces it ships to.
export default async function ShopProfile() {
  const { me, home } = await currentShop();
  if (!home) return <NotMember email={me?.email ?? ""} />;
  return (
    <>
      <PageHead title="Profile and rates" purpose="Jobs are matched to you by method, area and room. Your rates are what Zillions pays you per piece; the blanks are supplied." />
      {home.shop.role === "owner" ? <ShopForm action={shopProfileAction} v={{ ...home.shop, rates: home.rates }} /> : <p className="font-body">Only the shop owner changes the profile. Ask them, or write to us.</p>}
    </>
  );
}
