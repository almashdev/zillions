import { staticMeta } from "@/lib/pages";
import { JsonLd } from "@/features/seo/JsonLd";

export const metadata = staticMeta("/quote");

export default function QuoteLayout({ children }: { children: React.ReactNode }) {
  return <><JsonLd path="/quote" trail={[["Home", "/"], ["Get a quote"]]} />{children}</>;
}
