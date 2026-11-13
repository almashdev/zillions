import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Get a Quote | Zillions",
  description: "Build a custom quote for screen printing, embroidery, DTF, or DTG. Instant pricing on any quantity.",
  openGraph: {
    title: "Get a Quote | Zillions",
    description: "Build a custom quote for screen printing, embroidery, DTF, or DTG. Instant pricing on any quantity.",
  },
};

export default function QuoteLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
