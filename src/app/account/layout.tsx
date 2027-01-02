import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { KeepPlace } from "@almash/kit/ui/keep-place";
import { AccountTerms } from "@/features/r48/AccountPopups";
import { AccountTray } from "@/features/uploads/Trays";
import { PhoneBar } from "@/features/layout/PhoneBar";
import { currentCustomer } from "@/server/session";

// Every account page: the sign-in gate, then (when the terms changed since the customer last agreed) the one-click
// pop-up. The gate runs here, above the account skeleton's Suspense boundary, so a visitor gets a real 307 to sign-in
// (the proxy turns away visitors with no session cookie before this); a redirect from inside the boundary would
// stream as a 200 meta refresh (docs/almash-port/design-rules-reels.md, HTTP status).
const OPEN = /^\/account\/(login|verify|email)(\/|$)/;
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const path = (await headers()).get("x-pathname") ?? "/account";
  const me = await currentCustomer();
  if (!OPEN.test(path) && !me) redirect(`/account/login?next=${encodeURIComponent(path)}`);
  return <>{children}<KeepPlace /><AccountTerms /><AccountTray user={me?.id ?? null} />{me && !OPEN.test(path) && <PhoneBar bar="account" />}</>;
}
