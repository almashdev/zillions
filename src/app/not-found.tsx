import Link from "next/link";
import { NotFoundFrame } from "@/features/layout/NotFoundFrame";
import { currentTenant } from "@/server/tenant";

export const metadata = { title: "Page not found", robots: { index: false, follow: false } };

// A print shop store links only to its own pages: the price guides are ours alone.
export default async function NotFound() {
  const own = (await currentTenant().catch(() => null))?.is_platform !== false;
  return (
    <NotFoundFrame><div className="max-w-lg mx-auto px-4 py-24 text-center">
      <p className="label-red mb-2">404</p>
      <h1 className="font-display text-5xl tracking-widest mb-4">Page not found</h1>
      <p className="font-body mb-6">That page has moved or never existed. {own ? "The catalogue and the price guides are a good place to start again." : "The catalogue is a good place to start again."}</p>
      <p className="flex justify-center gap-4 font-body"><Link className="underline hover:text-brand-red" href="/catalog">Catalogue</Link>{own && <Link className="underline hover:text-brand-red" href="/cost">Price guides</Link>}<Link className="underline hover:text-brand-red" href="/">Home</Link></p>
    </div></NotFoundFrame>
  );
}
