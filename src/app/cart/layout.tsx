import { privateMeta } from "@/lib/pages";

export const metadata = privateMeta("Your cart");
export default function CartLayout({ children }: { children: React.ReactNode }) { return <>{children}</>; }
