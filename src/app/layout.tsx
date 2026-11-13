import type { Metadata, Viewport } from "next";
import { Bebas_Neue, Barlow_Condensed, Barlow } from "next/font/google";
import { Toaster } from "react-hot-toast";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { graph, jsonLdScript, organization, website } from "@almash/kit/seo";
import { currentTenant } from "@/server/tenant";
import { siteData } from "@/server/settings";
import { SITE, ORG } from "@/lib/site-seo";
import { TenantProvider } from "@/features/providers/TenantProvider";
import { CurrencyProvider } from "@/lib/currency/context";
import { CookieBanner } from "@/features/layout/CookieBanner";
import "./globals.css";

const bebasNeue = Bebas_Neue({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-bebas",
  display: "swap",
});

const barlowCondensed = Barlow_Condensed({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  variable: "--font-barlow-condensed",
  display: "swap",
});

const barlow = Barlow({
  weight: ["400", "500", "600"],
  subsets: ["latin"],
  variable: "--font-barlow",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export async function generateMetadata(): Promise<Metadata> {
  const tenant = await currentTenant().catch(() => null);
  const name = tenant?.name ?? "Zillions";
  return {
    metadataBase: new URL(SITE.origin),
    title: { default: name, template: `%s | ${name}` },
    description: ORG.description,
    icons: { icon: "/Icon.png", apple: "/Icon.png" },
    // a white-label storefront shares the catalogue: it is never indexed (docs/handoff/SEO_PAGES.md, canonical rules)
    ...(tenant && !tenant.is_zillions ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [tenant, data, h] = await Promise.all([currentTenant(), siteData().catch(() => null), headers()]);
  if (!tenant) notFound();
  const nonce = h.get("x-nonce") ?? undefined;
  const currency = data?.settings.currency;

  return (
    <html lang="en-CA" className={`${bebasNeue.variable} ${barlowCondensed.variable} ${barlow.variable}`}>
      <body className="font-body bg-white text-brand-black antialiased">
        {tenant.is_zillions && (
          <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: jsonLdScript(graph([organization(SITE, ORG), website(SITE)])) }} />
        )}
        <TenantProvider tenant={tenant} pricing={data?.settings.pricing ?? null}>
          <CurrencyProvider rate={currency ? (currency.rate ?? currency.fallback_rate) * (1 - currency.usd_markup_pct / 100) : null}>
            {children}
          </CurrencyProvider>
          <Toaster position="top-right" toastOptions={{ style: { fontFamily: "var(--font-barlow)", fontSize: "14px" } }} />
          <CookieBanner />
        </TenantProvider>
      </body>
    </html>
  );
}
