import { staticMeta } from "@/lib/pages";

export const metadata = staticMeta("/for-print-shops");

export default function ForPrintShopsLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
