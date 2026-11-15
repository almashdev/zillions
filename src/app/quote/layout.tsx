import type { Metadata } from "next";
import { forStore } from "@/server/store-meta";
import { staticMeta } from "@/lib/pages";
import { JsonLd } from "@/features/seo/JsonLd";

export function generateMetadata(): Promise<Metadata> { return forStore(staticMeta("/quote"), "Get a quote"); }

export default function QuoteLayout({ children }: { children: React.ReactNode }) {
  return <><JsonLd path="/quote" trail={[["Home", "/"], ["Get a quote"]]} />{children}</>;
}
