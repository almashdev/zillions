import type { Metadata, Viewport } from "next";
import { Bebas_Neue, Barlow_Condensed, Barlow } from "next/font/google";
import { Toaster } from "react-hot-toast";
import { getTenantFromHeaders } from "@/lib/tenant";
import { TenantProvider } from "@/components/providers/TenantProvider";
import { CurrencyProvider } from "@/lib/currency/context";
import { CookieBanner } from "@/components/CookieBanner";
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
  try {
    const tenant = await getTenantFromHeaders();
    const desc = tenant.is_zillions
      ? "Toronto's custom merch production house. Screen printing, embroidery, DTF, and DTG on 900+ products. Live pricing, instant ordering."
      : `${tenant.name}: Custom merch and branded products. Screen printing, embroidery, DTF, and DTG.`;
    return {
      title: {
        default: tenant.name,
        template: `%s | ${tenant.name}`,
      },
      description: desc,
      openGraph: {
        type: "website",
        siteName: tenant.name,
        description: desc,
        images: [{ url: "/Logo.png", width: 800, height: 400, alt: tenant.name }],
      },
      icons: {
        icon: "/Icon.png",
        apple: "/Icon.png",
      },
      twitter: {
        card: "summary",
        title: tenant.name,
        description: desc,
      },
      robots: { index: true, follow: true },
    };
  } catch {
    return {
      title: "Zillions",
      description: "Custom merch production house, Toronto.",
    };
  }
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const tenant = await getTenantFromHeaders();

  return (
    <html lang="en" className={`${bebasNeue.variable} ${barlowCondensed.variable} ${barlow.variable}`}>
      <body className="font-body bg-white text-brand-black antialiased">
        <TenantProvider tenant={tenant}>
          <CurrencyProvider>
            {children}
          </CurrencyProvider>
          <Toaster
            position="top-right"
            toastOptions={{
              style: {
                fontFamily: "var(--font-barlow)",
                fontSize: "14px",
              },
            }}
          />
          <CookieBanner />
        </TenantProvider>
      </body>
    </html>
  );
}
