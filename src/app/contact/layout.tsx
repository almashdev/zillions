import { staticMeta } from "@/lib/pages";

export const metadata = staticMeta("/contact");
export default function ContactLayout({ children }: { children: React.ReactNode }) { return <>{children}</>; }
