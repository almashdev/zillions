import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "For Print Shops | Zillions",
  description: "White-label merch production for print shops and decorators. Overflow capacity, wholesale pricing, and a full-featured ordering platform.",
  openGraph: {
    title: "For Print Shops | Zillions",
    description: "White-label merch production for print shops and decorators. Overflow capacity, wholesale pricing, and a full-featured ordering platform.",
    images: [{ url: "/Logo.png", width: 1200, height: 630 }],
  },
};

export default function ForPrintShopsLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
