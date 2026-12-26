"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, ClipboardList, Gift, Shirt, Store, User, Wallet, type LucideIcon } from "lucide-react";
import "./phone-bar.css";

type Item = [href: string, label: string, icon: LucideIcon];
const BARS: Record<"account" | "shop", Item[]> = {
  account: [["/catalog", "Shop", Shirt], ["/account/orders", "Orders", ClipboardList], ["/account/updates", "Updates", Bell], ["/account/rewards", "Rewards", Gift], ["/account/profile", "Profile", User]],
  shop: [["/shop", "Jobs", ClipboardList], ["/shop/payouts", "Payments", Wallet], ["/shop/store", "Your store", Store], ["/shop/profile", "Profile", User]]
};
// prefetch is off: a tap while Next still fetched the loading shell left the page without its title until a reload
/** The main pages of a signed-in portal, under the thumb on a phone: the same places as the tabs of the app. Wider screens keep their menu. */
export function PhoneBar({ bar }: { bar: keyof typeof BARS }) {
  const path = usePathname();
  const on = (h: string) => path === h || (h !== "/shop" && path.startsWith(`${h}/`)) || (h === "/shop" && path.startsWith("/shop/jobs"));
  return (
    <nav aria-label="Main pages" className="zil-bar">
      {BARS[bar].map(([h, label, Icon]) => <Link key={h} href={h} prefetch={false} aria-current={on(h) ? "page" : undefined}><Icon size={20} aria-hidden />{label}</Link>)}
    </nav>
  );
}
