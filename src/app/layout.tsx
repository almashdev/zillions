import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { headers } from "next/headers";
import { graph, jsonLdScript, organization, website } from "@almash/kit/seo";
import { currentTenant } from "@/server/tenant";
import { siteData } from "@/server/settings";
import { SITE, ORG } from "@/lib/site-seo";
import { giftShop } from "@/server/gift-cards";
import { TenantProvider } from "@/features/providers/TenantProvider";
import { CurrencyProvider } from "@/lib/currency/context";
import { CookieBanner } from "@/features/layout/CookieBanner";
import { UnsentForms } from "@/features/forms/UnsentForms";
import { Lens } from "@/features/layout/Lens";
import "@/features/motion/tokens.css";
import "@almash/kit/motion/motion.css";
import "@almash/kit/loader/loader.css";
import "./globals.css";
import "@almash/kit/ui/button-motion.css";
import "@almash/kit/select/select.css";
import "@almash/kit/ui/pill.css";
import { ButtonMotion } from "@almash/kit/ui/button-motion";
import { SelectSearch } from "@almash/kit/select";
import { Amounts } from "@almash/kit/forms/amounts";
import { MotionRuntime } from "@almash/kit/motion";
import { RouteProgress } from "@/features/loader/RouteProgress";
import { StaleGuard } from "@almash/kit/client-error/StaleGuard";
import { ReportErrors } from "@/lib/client-error/ReportErrors";
import { DomGuard } from "@/lib/client-error/DomGuard";
import { searchVerification } from "@almash/kit/seo";
import { AppShellMount } from "@/features/app-shell/AppShellMount";
import { accentVars } from "@/lib/store-theme";
import { env } from "@/server/env";
import { viewed } from "@/server/session";
import { ViewBanner } from "@/features/account/ViewBanner";

// Brand fonts are files in the repository (SIL Open Font License, src/app/fonts): no request to a font service at build
// time or from the visitor's browser.
const bebasNeue = localFont({ src: "./fonts/bebas-neue-latin-400-normal.woff2", weight: "400", variable: "--font-bebas", display: "swap" });
const barlowCondensed = localFont({
  src: [
    { path: "./fonts/barlow-condensed-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/barlow-condensed-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "./fonts/barlow-condensed-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "./fonts/barlow-condensed-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-barlow-condensed", display: "swap",
});
const barlow = localFont({
  src: [
    { path: "./fonts/barlow-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/barlow-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "./fonts/barlow-latin-600-normal.woff2", weight: "600", style: "normal" },
  ],
  variable: "--font-barlow", display: "swap",
});

// the portals' figures and save statuses for the motion kit (@almash/kit/motion)
const MOTION_HOOKS = { counters: "[data-stat]", statuses: "[data-saved]" };

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export async function generateMetadata(): Promise<Metadata> {
  const tenant = await currentTenant().catch(() => null);
  const name = tenant?.name ?? "Zillions";
  return {
    metadataBase: new URL(SITE.origin),
    verification: searchVerification(process.env),
    title: name,   // pages set their full title (the brand suffix is added once, by pageMeta)
    description: ORG.description,
    icons: { icon: "/Icon.png", apple: "/Icon.png" },
    // a white-label storefront shares the catalogue: it is never indexed (docs/handoff/SEO_PAGES.md, canonical rules)
    ...(tenant && !tenant.is_platform ? { robots: { index: false, follow: true } } : {}),
  };
}

/** Cloudflare rewrites every email address in a page to "[email protected]" before React starts, so React throws away the
 *  page it was sent and draws it again. Its own marks around the page switch that off. */
const EmailsAsWritten = ({ mark }: { mark: string }) => <div hidden dangerouslySetInnerHTML={{ __html: `<!--${mark}-->` }} />;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [tenant, data, h, view, gifts] = await Promise.all([currentTenant(), siteData().catch(() => null), headers(), viewed(), giftShop()]);
  if (!tenant) {
    // a host that is not a storefront (the server only routes known hosts here, so this is a retired storefront)
    return (<html lang="en-CA"><body><main style={{ padding: "4rem 1rem", textAlign: "center", fontFamily: "sans-serif" }}><h1>Storefront not found</h1><p>This address is not an active store.</p></main><SelectSearch /></body></html>);
  }
  const nonce = h.get("x-nonce") ?? undefined;
  const currency = data?.settings.currency;

  return (
    <html lang="en-CA" className={`${bebasNeue.variable} ${barlowCondensed.variable} ${barlow.variable}`} style={tenant.is_platform ? undefined : (accentVars(tenant.brand_colors.primary) ?? undefined) as React.CSSProperties | undefined}>
      <head><DomGuard shell={tenant.is_platform} />{env.turnstileSiteKey ? <meta name="zil-bot-key" content={env.turnstileSiteKey} /> : null}</head>
      <body className="font-body bg-white text-brand-black antialiased">
        <EmailsAsWritten mark="email_off" />
        {view && <ViewBanner {...view} />}
        <StaleGuard /><ReportErrors />
        <RouteProgress />
        {tenant.is_platform && (
          <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: jsonLdScript(graph([organization(SITE, ORG), website(SITE)])) }} />
        )}
        {tenant.is_platform && <AppShellMount />}
        <TenantProvider tenant={tenant} pricing={data?.settings.pricing ?? null} promo={tenant.is_platform ? data?.promo ?? null : null} gifts={!!gifts}>
          <UnsentForms />
          <CurrencyProvider rate={currency ? (currency.rate ?? currency.fallback_rate) * (1 - currency.usd_markup_pct / 100) : null}>
            {children}
          </CurrencyProvider>
          <CookieBanner />
          <Lens />
        </TenantProvider>
        <MotionRuntime hooks={MOTION_HOOKS} />
        <ButtonMotion /><SelectSearch /><Amounts />
        <EmailsAsWritten mark="/email_off" />
        {/* what a portal page sends after its loading picture comes after the body's end: it stays as written too */}
        <EmailsAsWritten mark="email_off" />
      </body>
    </html>
  );
}
