import { staticMeta } from "@/lib/pages";
import { JsonLd } from "@/features/seo/JsonLd";

export const metadata = staticMeta("/contact");
export default function ContactLayout({ children }: { children: React.ReactNode }) { return <><JsonLd path="/contact" trail={[["Home", "/"], ["Contact"]]} />{children}</>; }
