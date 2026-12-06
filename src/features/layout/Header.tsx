"use client";

import Link from "next/link";
import Image from "next/image";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import "@almash/kit/search/search.css";
import { SiteSearch } from "@almash/kit/search/widget";
import { SEARCH_GROUPS } from "@/features/search/groups";
import { Menu, X, ShoppingCart, ChevronDown, ArrowLeftRight } from "lucide-react";
import { useTenant } from "@/features/providers/TenantProvider";
import { useCartStore } from "@/lib/cart/cartStore";
import { useCurrency } from "@/lib/currency/context";
import { cn } from "@/lib/utils";

const ZILLIONS_LOGO = "/zillions-logo-white.png";

const SHOP_DROPDOWN = [
  { label: "T-Shirts", href: "/catalog?type=t-shirt" },
  { label: "Hoodies", href: "/catalog?type=hoodie" },
  { label: "Crewnecks", href: "/catalog?type=crewneck" },
  { label: "Hats", href: "/catalog?type=hat-snapback" },
  { label: "Tote Bags", href: "/catalog?type=tote-bag" },
  { label: "All Products", href: "/catalog" },
];

const SERVICES_DROPDOWN = [
  { label: "Screen Printing", href: "/services/screen-printing" },
  { label: "Embroidery", href: "/services/embroidery" },
  { label: "DTF Printing", href: "/services/dtf" },
  { label: "DTG Printing", href: "/services/dtg" },
];

export function Header() {
  const tenant = useTenant();
  const router = useRouter();
  const itemCount = useCartStore((s) => s.itemCount());
  const { currency, toggleCurrency } = useCurrency();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [servicesOpen, setServicesOpen] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  useEffect(() => {
    fetch("/api/account/me").then((r) => r.json()).then((d: { signedIn?: boolean }) => setIsLoggedIn(!!d.signedIn)).catch(() => {});
  }, []);

  return (
    <header className="sticky top-0 z-50 bg-brand-black text-white border-b border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">

          {/* Logo */}
          <Link href="/" className="flex items-center gap-3 flex-shrink-0">
            <span className="sr-only">{tenant.name} home</span>
            {tenant.logo_url ? (
              <Image
                src={tenant.logo_url}
                alt={tenant.name}
                width={140}
                height={40}
                className="h-10 w-auto object-contain"
              />
            ) : tenant.is_platform ? (
              <Image
                src={ZILLIONS_LOGO}
                alt="Zillions"
                width={160}
                height={40}
                className="h-9 w-auto object-contain"
              />
            ) : (
              <span className="font-display text-3xl tracking-widest text-brand-red leading-none">
                {tenant.name.toUpperCase()}
              </span>
            )}
          </Link>

          {/* Desktop Nav */}
          <nav className="hidden md:flex items-center gap-1">
            {/* Shop dropdown */}
            <div
              className="relative"
              onMouseEnter={() => setShopOpen(true)}
              onMouseLeave={() => setShopOpen(false)}
            >
              <button className="flex items-center gap-1 px-4 py-2 font-subheading text-sm font-semibold tracking-wide uppercase hover:text-brand-red transition-colors">
                Shop <ChevronDown className="w-3.5 h-3.5" />
              </button>
              {shopOpen && (
                <div className="absolute top-full left-0 bg-white text-brand-black shadow-xl min-w-[180px] py-1">
                  {SHOP_DROPDOWN.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="block px-5 py-2.5 font-subheading text-sm font-semibold uppercase tracking-wide hover:bg-brand-grey hover:text-brand-red transition-colors"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {tenant.is_platform && (<>
            {/* Services dropdown */}
            <div
              className="relative"
              onMouseEnter={() => setServicesOpen(true)}
              onMouseLeave={() => setServicesOpen(false)}
            >
              <button className="flex items-center gap-1 px-4 py-2 font-subheading text-sm font-semibold tracking-wide uppercase hover:text-brand-red transition-colors">
                Services <ChevronDown className="w-3.5 h-3.5" />
              </button>
              {servicesOpen && (
                <div className="absolute top-full left-0 bg-white text-brand-black shadow-xl min-w-[200px] py-1">
                  {SERVICES_DROPDOWN.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="block px-5 py-2.5 font-subheading text-sm font-semibold uppercase tracking-wide hover:bg-brand-grey hover:text-brand-red transition-colors"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>

            </>)}

            <Link
              href="/quote"
              className="px-4 py-2 font-subheading text-sm font-semibold tracking-wide uppercase hover:text-brand-red transition-colors"
            >
              Get a Quote
            </Link>

            {tenant.is_platform && (
            <Link
              href="/bundles"
              className="px-4 py-2 font-subheading text-sm font-semibold tracking-wide uppercase hover:text-brand-red transition-colors"
            >
              Bundles
            </Link>
            )}

            {tenant.is_platform && (
              <Link
                href="/for-print-shops"
                className="px-4 py-2 font-subheading text-sm font-semibold tracking-wide uppercase hover:text-brand-red transition-colors"
              >
                For Print Shops
              </Link>
            )}

            {isLoggedIn ? (
              <Link
                href="/account/orders"
                className="px-4 py-2 font-subheading text-xs font-semibold tracking-wide uppercase text-white/60 hover:text-white transition-colors"
              >
                Account
              </Link>
            ) : (
              <Link
                href="/account/login"
                className="px-4 py-2 font-subheading text-xs font-semibold tracking-wide uppercase text-white/60 hover:text-white transition-colors"
              >
                Login
              </Link>
            )}

            <Link data-bm="sm"
              href="/catalog"
              className="ml-2 px-5 py-2 bg-brand-red font-subheading text-sm font-semibold tracking-wide uppercase hover:bg-brand-red-dark transition-colors"
            >
              Start Your Order
            </Link>

            {/* Currency toggle */}
            <button
              onClick={toggleCurrency}
              className="flex items-center gap-1 ml-2 px-2 py-1 font-subheading text-xs font-semibold tracking-widest border border-white/20 hover:border-brand-red transition-colors"
              aria-label={`${currency}, switch currency`}
            >
              <ArrowLeftRight className="w-3 h-3" />
              {currency}
            </button>

            {/* Cart */}
            <Link
              href="/cart"
              className="relative ml-2 p-2 hover:text-brand-red transition-colors"
                          >
              <ShoppingCart className="w-5 h-5" aria-hidden="true" />
              <span className="sr-only">Cart</span>
              {itemCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-brand-red text-white text-xs font-bold w-5 h-5 rounded-full flex items-center justify-center font-body">
                  {itemCount > 999 ? "999+" : itemCount}
                </span>
              )}
            </Link>
          </nav>

          {/* Mobile: cart + hamburger */}
          <div className="flex items-center gap-3">
            {tenant.is_platform && <SiteSearch brand="Zillions" groups={SEARCH_GROUPS} navigate={router.push} />}
            <Link href="/cart" className="relative p-2 md:hidden">
              <ShoppingCart className="w-5 h-5" aria-hidden="true" />
              <span className="sr-only">Cart</span>
              {itemCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-brand-red text-white text-xs font-bold w-5 h-5 rounded-full flex items-center justify-center">
                  {itemCount > 999 ? "999+" : itemCount}
                </span>
              )}
            </Link>
            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="p-2 hover:text-brand-red transition-colors md:hidden"
              aria-label="Toggle menu"
            >
              {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileOpen && (
        <div className="md:hidden bg-brand-black border-t border-white/10">
          <nav className="px-4 py-3 flex flex-col">

            {/* Shop */}
            <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-white/60 pt-3 pb-1">Shop</p>
            {SHOP_DROPDOWN.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="block py-2 pl-2 font-subheading text-sm font-semibold uppercase tracking-wide hover:text-brand-red transition-colors"
              >
                {item.label}
              </Link>
            ))}

            <div className="my-2 border-t border-white/10" />

            {tenant.is_platform && (<>
            {/* Services */}
            <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-white/60 pt-1 pb-1">Services</p>
            {SERVICES_DROPDOWN.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="block py-2 pl-2 font-subheading text-sm font-semibold uppercase tracking-wide hover:text-brand-red transition-colors"
              >
                {item.label}
              </Link>
            ))}

            <div className="my-2 border-t border-white/10" />
            </>)}

            <Link
              href="/quote"
              onClick={() => setMobileOpen(false)}
              className="block py-2 font-subheading text-sm font-semibold uppercase tracking-wide hover:text-brand-red transition-colors"
            >
              Get a Quote
            </Link>
            {tenant.is_platform && (
            <Link
              href="/bundles"
              onClick={() => setMobileOpen(false)}
              className="block py-2 font-subheading text-sm font-semibold uppercase tracking-wide hover:text-brand-red transition-colors"
            >
              Bundles
            </Link>
            )}
            {tenant.is_platform && (
              <Link
                href="/for-print-shops"
                onClick={() => setMobileOpen(false)}
                className="block py-2 font-subheading text-sm font-semibold uppercase tracking-wide hover:text-brand-red transition-colors"
              >
                For Print Shops
              </Link>
            )}

            <div className="my-2 border-t border-white/10" />

            <div className="flex items-center justify-between py-2">
              {isLoggedIn ? (
                <Link
                  href="/account/orders"
                  onClick={() => setMobileOpen(false)}
                  className="font-subheading text-xs font-semibold uppercase tracking-wide text-white/60 hover:text-white transition-colors"
                >
                  Account
                </Link>
              ) : (
                <Link
                  href="/account/login"
                  onClick={() => setMobileOpen(false)}
                  className="font-subheading text-xs font-semibold uppercase tracking-wide text-white/60 hover:text-white transition-colors"
                >
                  Login
                </Link>
              )}
              <button
                onClick={toggleCurrency}
                className="flex items-center gap-1.5 font-subheading text-xs font-semibold tracking-widest border border-white/20 hover:border-brand-red transition-colors px-2 py-1"
                aria-label={`${currency}, switch currency`}
              >
                <ArrowLeftRight className="w-3 h-3" />
                {currency}
              </button>
            </div>

            <Link data-bm="primary"
              href="/catalog"
              onClick={() => setMobileOpen(false)}
              className={cn(
                "mt-2 block text-center py-3 bg-brand-red font-subheading font-semibold uppercase tracking-wide text-sm hover:bg-brand-red-dark transition-colors"
              )}
            >
              Start Your Order
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
