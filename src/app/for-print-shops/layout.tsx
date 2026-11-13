import { staticMeta } from "@/lib/pages";
import { JsonLd } from "@/features/seo/JsonLd";

export const metadata = staticMeta("/for-print-shops");

export default function ForPrintShopsLayout({ children }: { children: React.ReactNode }) {
  return <><JsonLd path="/for-print-shops" trail={[["Home", "/"], ["For print shops"]]} />{children}</>;
}
