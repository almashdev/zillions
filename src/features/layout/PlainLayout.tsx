import Image from "next/image";
import Link from "next/link";
import { ZILLIONS_LOGO } from "@/lib/brand-logo";
import { currentTenant } from "@/server/tenant";

/** A page for one task (sign a proof, answer a purchase order): the brand on top, no menu, no cart, no games. The brand is
 *  the store's own on a print shop's store. */
export async function PlainLayout({ children }: { children: React.ReactNode }) {
  const t = await currentTenant();
  return (
    <div className="min-h-screen flex flex-col">
      <header className="bg-brand-black text-white"><div className="max-w-3xl mx-auto px-4 h-16 flex items-center">
        <Link href="/" className="inline-flex items-center min-h-11"><span className="sr-only">{t?.name ?? "Zillions"} home</span>
          {t && !t.is_platform ? (t.logo_url ? <Image src={t.logo_url} alt="" width={140} height={40} className="h-10 w-auto object-contain" /> : <span className="font-display text-3xl tracking-widest leading-none">{t.name.toUpperCase()}</span>)
            : <Image src={ZILLIONS_LOGO} alt="" width={160} height={40} className="h-9 w-auto object-contain" />}</Link>
      </div></header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-brand-grey-dark"><p className="max-w-3xl mx-auto px-4 py-5 font-body text-sm text-brand-black/70 flex flex-wrap gap-x-5 gap-y-1"><span>{t?.name ?? "Zillions"}</span>{t && !t.is_platform ? <a href={`mailto:${t.contact_email}`} className="underline hover:text-brand-red break-all">{t.contact_email}</a> : <Link href="/contact" className="underline hover:text-brand-red">Contact us</Link>}<Link href="/privacy" className="underline hover:text-brand-red">Privacy</Link></p></footer>
    </div>
  );
}
