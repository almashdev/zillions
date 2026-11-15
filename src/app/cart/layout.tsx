import type { Metadata } from "next";
import { forStore } from "@/server/store-meta";
import { privateMeta } from "@/lib/pages";

export function generateMetadata(): Promise<Metadata> { return forStore(privateMeta("Your cart")); }
export default function CartLayout({ children }: { children: React.ReactNode }) { return <>{children}</>; }
