import { staticMeta } from "@/lib/pages";

export const metadata = staticMeta("/quote");

export default function QuoteLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
