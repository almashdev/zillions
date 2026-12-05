import Link from "next/link";
import Image from "next/image";
import { MotionPauseToggle } from "@/features/motion/react";
import { Instagram, Mail, Phone, MapPin } from "lucide-react";

function formatPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("1")) {
    return `+1 (${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `+1 (${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  return raw;
}

// Server component - read tenant from context via prop
export function Footer({ tenant }: { tenant: { name: string; contact_email: string; contact_phone: string | null; is_platform: boolean; plan: string } }) {
  return (
    <footer className="bg-brand-black text-white mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-10">

          {/* Brand */}
          <div className="col-span-2 md:col-span-2">
            {tenant.is_platform ? (
              <Image
                src="/zillions-logo-white.png"
                alt="Zillions"
                width={160}
                height={44}
                className="h-10 w-auto"
              />
            ) : (
              <span className="font-display text-4xl tracking-widest text-brand-red">
                {tenant.name.toUpperCase()}
              </span>
            )}
            <p className="mt-4 font-body text-sm text-white/60 max-w-xs leading-relaxed">
              {tenant.is_platform
                ? "Custom merch production house. Screen printing, embroidery, DTF, and DTG. Toronto\u2019s source for quality branded goods."
                : "Custom merch and branded products. Screen printing, embroidery, DTF, and DTG."}
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <a
                href={`mailto:${tenant.contact_email}`}
                className="flex items-center gap-2.5 text-sm text-white/70 hover:text-brand-red-on-dark transition-colors py-2 min-h-11"
              >
                <Mail className="w-4 h-4 flex-shrink-0" />
                {tenant.contact_email}
              </a>
              {tenant.contact_phone && (
                <a
                  href={`tel:${tenant.contact_phone}`}
                  className="flex items-center gap-2.5 text-sm text-white/70 hover:text-brand-red-on-dark transition-colors py-2 min-h-11"
                >
                  <Phone className="w-4 h-4 flex-shrink-0" />
                  {formatPhone(tenant.contact_phone)}
                </a>
              )}
              {tenant.is_platform && (
                <span className="flex items-center gap-2.5 text-sm text-white/70">
                  <MapPin className="w-4 h-4 flex-shrink-0" />
                  Toronto, Canada
                </span>
              )}
            </div>
          </div>

          {/* Shop */}
          <div>
            <h2 className="font-subheading text-sm font-semibold uppercase tracking-widest text-brand-red-on-dark mb-4">
              Shop
            </h2>
            <ul className="space-y-0.5">
              {[
                { label: "T-Shirts", href: "/catalog?type=t-shirt" },
                { label: "Hoodies", href: "/catalog?type=hoodie" },
                { label: "Hats", href: "/catalog?type=hat-snapback" },
                { label: "Tote Bags", href: "/catalog?type=tote-bag" },
                { label: "All Products", href: "/catalog" },
              ].map((l) => (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    className="inline-block text-sm text-white/70 hover:text-white transition-colors py-2.5"
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Services */}
          <div>
            <h2 className="font-subheading text-sm font-semibold uppercase tracking-widest text-brand-red-on-dark mb-4">
              Services
            </h2>
            <ul className="space-y-0.5">
              {[
                { label: "Get a Quote", href: "/quote" },
                { label: "Contact", href: "/contact" },
                ...(tenant.is_platform
                  ? [
                      { label: "Screen Printing", href: "/services/screen-printing" },
                      { label: "Embroidery", href: "/services/embroidery" },
                      { label: "DTF Printing", href: "/services/dtf" },
                      { label: "DTG Printing", href: "/services/dtg" },
                      { label: "Compare Methods", href: "/services" },
                      { label: "Bundles", href: "/bundles" },
                      { label: "For Print Shops", href: "/for-print-shops" },
                      { label: "Partner Print Shops", href: "/print-shops" },
                      { label: "Blog", href: "/blog" },
                      { label: "Price Guides", href: "/cost" },
                      { label: "Custom Merch by Product", href: "/custom" },
                      { label: "Apparel Brands", href: "/brands" },
                      { label: "Decoration Glossary", href: "/decoration" },
                      { label: "Design Placement", href: "/placement" },
                      { label: "Merch by Use Case", href: "/for" },
                      { label: "Shipping by Place", href: "/in" },
                      { label: "Compare Methods and Placements", href: "/compare" },
                      { label: "Shipping", href: "/shipping" },
                      { label: "Careers", href: "/careers" },
                    ]
                  : []),
              ].map((l, i) => (
                <li key={`${l.href}-${i}`}>
                  <Link
                    href={l.href}
                    className="inline-block text-sm text-white/70 hover:text-white transition-colors py-2.5"
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="mt-12 pt-8 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex flex-col sm:flex-row items-center gap-3">
            <p className="text-xs text-white/60">
              &copy; {new Date().getFullYear()} {tenant.name}. All rights reserved.
            </p>
            <nav aria-label="Company" className="flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs">
              {(tenant.is_platform ? [["About", "/about"], ["FAQ", "/faq"], ["How it works", "/how-it-works"], ["Guides", "/guides"], ["Reviews", "/reviews"], ["Cancellations", "/cancellations"]] : []).concat([["Terms", "/terms"], ["Privacy", "/privacy"]]).map(([label, href]) => (
                <Link key={href} href={href} className="inline-block py-3 text-white/70 hover:text-white transition-colors">{label}</Link>
              ))}
            </nav>
          </div>

          {tenant.is_platform && (
            <a
              href="https://instagram.com/zillions.ca"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 text-xs text-white/60 hover:text-brand-red-on-dark transition-colors py-3 min-h-11"
              aria-label="@zillions.ca on Instagram"
            >
              <Instagram className="w-4 h-4" />
              @zillions.ca
            </a>
          )}
          <MotionPauseToggle className="text-xs text-white/60 underline underline-offset-2 py-3 min-h-11 hover:text-brand-red-on-dark" />
        </div>
      </div>
    </footer>
  );
}
