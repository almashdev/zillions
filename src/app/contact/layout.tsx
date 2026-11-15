import type { Metadata } from "next";
import { forStore } from "@/server/store-meta";
import { staticMeta } from "@/lib/pages";
import { JsonLd } from "@/features/seo/JsonLd";

export function generateMetadata(): Promise<Metadata> { return forStore(staticMeta("/contact"), "Contact"); }
export default function ContactLayout({ children }: { children: React.ReactNode }) { return <><JsonLd path="/contact" trail={[["Home", "/"], ["Contact"]]} />{children}</>; }
