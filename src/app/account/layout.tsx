import { AccountTerms } from "@/features/r48/AccountPopups";

// Every account page: when the terms changed since the customer last agreed, the one-click pop-up comes first.
export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return <>{children}<AccountTerms /></>;
}
