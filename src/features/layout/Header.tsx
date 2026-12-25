"use client";

import Link from "next/link";
import Image from "next/image";
import { useState, useEffect, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import "@almash/kit/search/search.css";
import { SiteSearch } from "@almash/kit/search/widget";
import { SEARCH_GROUPS } from "@/features/search/groups";
import { Menu, X, ShoppingCart, ArrowLeftRight } from "lucide-react";
import { ZILLIONS_LOGO } from "@/lib/brand-logo";
import { useTenant } from "@/features/providers/TenantProvider";
import { useCartItems } from "@/lib/cart/cartStore";
import { useCurrency } from "@/lib/currency/context";
import { cn } from "@/lib/utils";
import { SiteMenu } from "@almash/kit/site-menu";
import { menuFor } from "./menu";


const menuVars = { "--sm-fg": "#fff", "--sm-hover": "var(--color-brand-red, #e11d2e)", "--sm-panel-bg": "#fff", "--sm-panel-fg": "#111", "--sm-border": "rgb(255 255 255 / .15)", "--sm-gap": "1.25rem", "--sm-size": ".875rem" } as CSSProperties;

export function Header() {
  const tenant = useTenant();
  const router = useRouter();
  const itemCount = useCartItems().reduce((n, i) => n + i.quantity, 0);
  const { currency, toggleCurrency } = useCurrency();
  const [mobileOpen, setMobileOpen] = useState(false);
  const items = menuFor(tenant.is_platform);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  useEffect(() => {
    fetch("/api/account/me").then((r) => r.json()).then((d: { signedIn?: boolean }) => setIsLoggedIn(!!d.signedIn)).catch(() => {});
  }, []);

  return (
    <header className="sticky top-0 z-50 bg-brand-black text-white border-b border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">

          {/* Logo */}
          <Link href="/" className="flex min-w-0 items-center gap-3">
            <span className="sr-only">{tenant.name} home</span>
            {tenant.logo_url ? (
              <Image
                src={tenant.logo_url}
                alt={tenant.name}
                width={140}
                height={40}
                className="h-10 w-auto min-w-0 object-contain object-left"
              />
            ) : tenant.is_platform ? (
              <Image
                src={ZILLIONS_LOGO}
                alt="Zillions"
                width={160}
                height={40}
                className="h-9 w-auto min-w-0 object-contain object-left"
              />
            ) : (
              <span className="font-display text-3xl tracking-widest text-brand-red leading-none">
                {tenant.name.toUpperCase()}
              </span>
            )}
          </Link>

          {/* Desktop Nav: REQ-083, links from menu.ts */}
          <nav className="hidden lg:flex items-center gap-1" aria-label="Main">
            <div className="text-white" style={menuVars}><SiteMenu items={items} label="Main" /></div>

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
          <div className="flex shrink-0 items-center gap-1.5 min-[360px]:gap-3">
            {tenant.is_platform && <SiteSearch brand="Zillions" groups={SEARCH_GROUPS} navigate={router.push} />}
            <Link href="/cart" className="relative p-2 lg:hidden">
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
              className="p-2 hover:text-brand-red transition-colors lg:hidden"
              aria-label="Toggle menu"
            >
              {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileOpen && (
        <div className="lg:hidden bg-brand-black border-t border-white/10">
          <nav className="px-4 py-3 flex flex-col">
            <div className="text-white" style={menuVars}><SiteMenu items={items} variant="stack" label="Menu" onNavigate={() => setMobileOpen(false)} /></div>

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
