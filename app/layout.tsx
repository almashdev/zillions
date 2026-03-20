import type { Metadata } from "next";
import { Bebas_Neue, Barlow_Condensed, Barlow } from "next/font/google";
import { Toaster } from "react-hot-toast";
import { getTenantFromHeaders } from "@/lib/tenant";
import { TenantProvider } from "@/components/providers/TenantProvider";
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

export async function generateMetadata(): Promise<Metadata> {
  try {
    const tenant = await getTenantFromHeaders();
    return {
      title: {
        default: tenant.name,
        template: `%s | ${tenant.name}`,
      },
      description: `${tenant.name} — Custom merch and promotional products in Toronto.`,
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
          {children}
          <Toaster
            position="top-right"
            toastOptions={{
              style: {
                fontFamily: "var(--font-barlow)",
                fontSize: "14px",
              },
            }}
          />
        </TenantProvider>
      </body>
    </html>
  );
}
