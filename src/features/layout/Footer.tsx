import Link from "next/link";
import Image from "next/image";
import { MotionPauseToggle } from "@almash/kit/motion";
import { footerGroups } from "./menu";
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
export function Footer({ tenant, gifts = false }: { gifts?: boolean; tenant: { name: string; contact_email: string; contact_phone: string | null; is_platform: boolean; plan: string } }) {
  return (
    <footer className="bg-brand-black text-white mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-[1.6fr_repeat(6,1fr)] gap-x-6 gap-y-10">

          {/* Brand */}
          <div className="col-span-2 md:col-span-3 lg:col-span-1">
            {tenant.is_platform ? (
              <Image
                src="/zillions-logo-white.webp"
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
                ? "Custom merch made to order: screen printing, embroidery, DTF and DTG, shipped across Canada."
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
                  Toronto, Ontario, Canada
                </span>
              )}
            </div>
          </div>

          {footerGroups(tenant.is_platform, gifts).map((g) => (
            <nav key={g.title} aria-label={`${g.title}, footer`}>
              <h2 className="font-subheading text-sm font-semibold uppercase tracking-widest text-brand-red-on-dark mb-2">{g.title}</h2>
              <ul>{g.links.map(([label, href]) => <li key={href}><Link href={href} prefetch={false} className="flex items-center min-h-11 text-sm text-white/70 hover:text-white transition-colors">{label}</Link></li>)}</ul>
            </nav>
          ))}
        </div>

        {/* Bottom bar */}
        <div className="mt-12 pt-8 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex flex-col sm:flex-row items-center gap-3">
            <p className="text-xs text-white/60">
              &copy; {new Date().getFullYear()} {tenant.name}. All rights reserved.
            </p>
            <nav aria-label="Company" className="flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs">
              {(tenant.is_platform ? [["About", "/about"], ["Reviews", "/reviews"], ["Partner programme", "/partners"], ["Careers", "/careers"], ["Notes", "/notes"]] : []).concat([["Terms", "/terms"], ["Privacy", "/privacy"]]).map(([label, href]) => (
                <Link key={href} href={href} className="inline-flex min-h-11 items-center text-white/70 hover:text-white transition-colors">{label}</Link>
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
