import Link from "next/link";

export const metadata = { title: "Not found" };
// A record that is gone or a mistyped address inside the portal: the menu stays, and the way back is the first page.
export default function NotFound() { return (<><h1 className="font-display text-4xl tracking-widest mb-2">We could not find that</h1><p className="font-body mb-6">The record may be removed, or the address is mistyped. Pick a page in the menu, or search for it by name or number.</p><Link data-bm="primary" href="/staff" className="inline-flex h-12 items-center px-6 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm">Back to your first page</Link></>); }
