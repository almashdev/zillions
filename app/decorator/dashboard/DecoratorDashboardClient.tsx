"use client";

import { useState } from "react";
import Link from "next/link";
import type { Tenant, Order, Quote } from "@/types/database";
import { formatCADFromDollars } from "@/lib/utils";
import { format } from "date-fns";
import {
  ShoppingBag, DollarSign, Settings, Palette, BarChart3,
  ExternalLink, Zap, CheckCircle, AlertCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import toast from "react-hot-toast";

type Tab = "orders" | "quotes" | "branding" | "pricing" | "settings";

interface DecoratorDashboardClientProps {
  tenant: Tenant;
  orders: Order[];
  quotes: Quote[];
}

const STATUS_COLORS: Record<string, string> = {
  pending: "bg-yellow-100 text-yellow-800",
  confirmed: "bg-blue-100 text-blue-800",
  in_production: "bg-purple-100 text-purple-800",
  shipped: "bg-orange-100 text-orange-800",
  delivered: "bg-green-100 text-green-800",
  cancelled: "bg-red-100 text-red-800",
  refunded: "bg-grey-100 text-grey-800",
};

export function DecoratorDashboardClient({
  tenant, orders, quotes,
}: DecoratorDashboardClientProps) {
  const [activeTab, setActiveTab] = useState<Tab>("orders");

  const TABS = [
    { id: "orders" as Tab, label: "Orders", icon: ShoppingBag, count: orders.length },
    { id: "quotes" as Tab, label: "Quotes", icon: DollarSign, count: quotes.length },
    { id: "branding" as Tab, label: "Branding", icon: Palette, count: null },
    { id: "pricing" as Tab, label: "Pricing", icon: BarChart3, count: null },
    { id: "settings" as Tab, label: "Settings", icon: Settings, count: null },
  ];

  const totalRevenue = orders
    .filter((o) => o.status === "confirmed" || o.status === "in_production" || o.status === "shipped" || o.status === "delivered")
    .reduce((sum, o) => sum + Number(o.total_cad), 0);

  return (
    <div className="min-h-screen bg-brand-grey">
      {/* Top bar */}
      <div className="bg-brand-black text-white px-6 py-4 flex items-center justify-between">
        <div>
          <Link href="/" className="font-display text-2xl tracking-widest text-brand-red">
            ZILLIONS
          </Link>
          <span className="ml-3 font-subheading text-sm text-white/40 uppercase tracking-widest">
            Dashboard
          </span>
        </div>
        <div className="flex items-center gap-4">
          <a
            href={`https://${tenant.slug}.${process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "zillions.ca"}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 font-subheading text-xs text-white/60 hover:text-white transition-colors uppercase tracking-wide"
          >
            View Store <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <span className={cn(
            "px-2.5 py-1 font-subheading text-xs font-semibold uppercase tracking-wide",
            tenant.plan === "paid" ? "bg-brand-red text-white" : "bg-white/10 text-white/60"
          )}>
            {tenant.plan === "paid" ? "Pro" : "Free"} Plan
          </span>
        </div>
      </div>

      {/* Stats strip */}
      <div className="bg-white border-b border-brand-grey-dark px-6 py-4">
        <div className="max-w-6xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-6">
          {[
            { label: "Total Orders", value: orders.length.toString() },
            { label: "Revenue", value: formatCADFromDollars(totalRevenue) },
            { label: "Pending Quotes", value: quotes.filter((q) => q.status === "new").length.toString() },
            { label: "Platform Fee", value: `${tenant.platform_fee_pct}%` },
          ].map((stat) => (
            <div key={stat.label}>
              <p className="font-body text-xs text-brand-black/40 uppercase tracking-wide">{stat.label}</p>
              <p className="font-display text-2xl tracking-widest mt-0.5">{stat.value}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Stripe connect alert */}
      {!tenant.stripe_account_id && (
        <div className="bg-yellow-50 border-b border-yellow-200 px-6 py-3">
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 font-body text-sm text-yellow-800">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              Connect your Stripe account to receive payments from customers.
            </div>
            <a
              href="/api/decorator/stripe/connect"
              className="px-4 py-2 bg-brand-black text-white font-subheading text-xs font-semibold uppercase tracking-wide hover:bg-brand-red transition-colors flex-shrink-0"
            >
              Connect Stripe
            </a>
          </div>
        </div>
      )}

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
        {/* Tabs */}
        <div className="flex gap-1 mb-6 border-b border-brand-grey-dark">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "flex items-center gap-2 px-4 py-3 font-subheading text-sm font-semibold uppercase tracking-wide border-b-2 -mb-px transition-colors",
                  activeTab === tab.id
                    ? "border-brand-red text-brand-red"
                    : "border-transparent text-brand-black/50 hover:text-brand-black"
                )}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
                {tab.count !== null && tab.count > 0 && (
                  <span className="bg-brand-red text-white text-xs font-bold w-5 h-5 rounded-full flex items-center justify-center font-body">
                    {tab.count > 9 ? "9+" : tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Orders tab */}
        {activeTab === "orders" && (
          <div>
            {orders.length === 0 ? (
              <div className="text-center py-16 text-brand-black/40">
                <ShoppingBag className="w-12 h-12 mx-auto mb-4 opacity-30" />
                <p className="font-subheading text-lg uppercase tracking-wide">No orders yet</p>
                <p className="font-body text-sm mt-2">Orders from your storefront will appear here.</p>
              </div>
            ) : (
              <div className="bg-white border border-brand-grey-dark overflow-hidden">
                <table className="w-full">
                  <thead className="bg-brand-grey border-b border-brand-grey-dark">
                    <tr>
                      {["Order ID", "Customer", "Total", "Status", "Date", ""].map((h) => (
                        <th key={h} className="px-4 py-3 text-left font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-grey-dark">
                    {orders.map((order) => (
                      <tr key={order.id} className="hover:bg-brand-grey/50 transition-colors">
                        <td className="px-4 py-3 font-body text-sm font-semibold">
                          #{order.id.slice(0, 8).toUpperCase()}
                        </td>
                        <td className="px-4 py-3 font-body text-sm text-brand-black/70">
                          {order.customer_name}
                          <br />
                          <span className="text-xs text-brand-black/40">{order.customer_email}</span>
                        </td>
                        <td className="px-4 py-3 font-body text-sm font-semibold">
                          {formatCADFromDollars(Number(order.total_cad))}
                        </td>
                        <td className="px-4 py-3">
                          <span className={cn("px-2 py-1 rounded text-xs font-semibold font-subheading uppercase tracking-wide", STATUS_COLORS[order.status] ?? "bg-grey-100 text-grey-600")}>
                            {order.status.replace("_", " ")}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-body text-xs text-brand-black/40">
                          {format(new Date(order.created_at), "MMM d, yyyy")}
                        </td>
                        <td className="px-4 py-3">
                          <Link href={`/decorator/orders/${order.id}`} className="font-body text-xs text-brand-red hover:underline">
                            View
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Quotes tab */}
        {activeTab === "quotes" && (
          <div>
            {quotes.length === 0 ? (
              <div className="text-center py-16 text-brand-black/40">
                <DollarSign className="w-12 h-12 mx-auto mb-4 opacity-30" />
                <p className="font-subheading text-lg uppercase tracking-wide">No quotes yet</p>
              </div>
            ) : (
              <div className="bg-white border border-brand-grey-dark overflow-hidden">
                <table className="w-full">
                  <thead className="bg-brand-grey border-b border-brand-grey-dark">
                    <tr>
                      {["Customer", "Product", "Estimate", "Status", "Date"].map((h) => (
                        <th key={h} className="px-4 py-3 text-left font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-grey-dark">
                    {quotes.map((quote) => (
                      <tr key={quote.id} className="hover:bg-brand-grey/50 transition-colors">
                        <td className="px-4 py-3 font-body text-sm">
                          {quote.name}
                          <br />
                          <span className="text-xs text-brand-black/40">{quote.email}</span>
                        </td>
                        <td className="px-4 py-3 font-body text-sm text-brand-black/70">
                          {quote.product_type} × {quote.quantity}
                        </td>
                        <td className="px-4 py-3 font-body text-sm">
                          {quote.estimated_low && quote.estimated_high ? (
                            <span>
                              {formatCADFromDollars(Number(quote.estimated_low))} –{" "}
                              {formatCADFromDollars(Number(quote.estimated_high))}
                            </span>
                          ) : "—"}
                        </td>
                        <td className="px-4 py-3">
                          <span className={cn(
                            "px-2 py-1 text-xs font-semibold font-subheading uppercase tracking-wide",
                            quote.status === "new" ? "bg-yellow-100 text-yellow-800" : "bg-green-100 text-green-800"
                          )}>
                            {quote.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-body text-xs text-brand-black/40">
                          {format(new Date(quote.created_at), "MMM d, yyyy")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Branding tab */}
        {activeTab === "branding" && (
          <BrandingTab tenant={tenant} />
        )}

        {/* Settings tab */}
        {activeTab === "settings" && (
          <SettingsTab tenant={tenant} />
        )}

        {/* Pricing tab */}
        {activeTab === "pricing" && (
          <div className="bg-white border border-brand-grey-dark p-8 text-center">
            <BarChart3 className="w-10 h-10 mx-auto mb-4 text-brand-black/20" />
            <h2 className="font-display text-3xl tracking-widest mb-3">Custom Pricing</h2>
            <p className="font-body text-sm text-brand-black/60 max-w-sm mx-auto mb-6">
              Set your own rates for each print method, qty tier, and color count.
              Your customers see your prices — Zillions base rates are never shown.
            </p>
            <p className="font-body text-sm text-brand-black/40">
              Pricing editor coming in the next update. For now, contact{" "}
              <a href="mailto:info@zillions.ca" className="text-brand-red hover:underline">
                info@zillions.ca
              </a>{" "}
              to set your custom rates.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function BrandingTab({ tenant }: { tenant: Tenant }) {
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState(tenant.name);
  const [primaryColor, setPrimaryColor] = useState(
    (tenant.brand_colors as { primary: string }).primary ?? "#cc0000"
  );

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/decorator/update-branding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, brandColors: { primary: primaryColor, secondary: "#0a0a0a" } }),
      });
      if (!res.ok) throw new Error("Failed to save");
      toast.success("Branding updated!");
    } catch {
      toast.error("Failed to save branding");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white border border-brand-grey-dark p-8 max-w-xl">
      <h2 className="font-display text-3xl tracking-widest mb-6">Your Branding</h2>
      <div className="flex flex-col gap-4">
        <div>
          <label className="block label-red mb-1.5">Business Name</label>
          <input className="w-full h-11 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
            value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className="block label-red mb-1.5">Brand Color</label>
          <div className="flex items-center gap-3">
            <input type="color" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)}
              className="w-12 h-12 border border-brand-grey-dark cursor-pointer" />
            <span className="font-body text-sm text-brand-black/60">{primaryColor}</span>
          </div>
        </div>
        <div>
          <label className="block label-red mb-1.5">Your Subdomain</label>
          <div className="flex items-center h-11 px-3 bg-brand-grey border border-brand-grey-dark font-body text-sm text-brand-black/50">
            {tenant.slug}.zillions.ca
          </div>
        </div>
        <button onClick={handleSave} disabled={saving}
          className="mt-2 py-3 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors disabled:opacity-50">
          {saving ? "Saving..." : "Save Branding"}
        </button>
      </div>
    </div>
  );
}

function SettingsTab({ tenant }: { tenant: Tenant }) {
  const [domain, setDomain] = useState(tenant.custom_domain ?? "");
  const [savingDomain, setSavingDomain] = useState(false);

  const handleSaveDomain = async () => {
    setSavingDomain(true);
    try {
      const res = await fetch("/api/decorator/update-domain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customDomain: domain }),
      });
      if (!res.ok) throw new Error("Failed to save");
      toast.success("Domain saved!");
    } catch {
      toast.error("Failed to save domain");
    } finally {
      setSavingDomain(false);
    }
  };

  return (
    <div className="bg-white border border-brand-grey-dark p-8 max-w-xl">
      <h2 className="font-display text-3xl tracking-widest mb-6">Settings</h2>

      {/* Stripe Connect status */}
      <div className="mb-6 pb-6 border-b border-brand-grey-dark">
        <h3 className="font-subheading text-sm font-semibold uppercase tracking-widest mb-3">
          Stripe Account
        </h3>
        {tenant.stripe_account_id ? (
          <div className="flex items-center gap-2 font-body text-sm text-green-700">
            <CheckCircle className="w-4 h-4" />
            Connected — {tenant.stripe_account_id}
          </div>
        ) : (
          <a href="/api/decorator/stripe/connect"
            className="inline-flex items-center gap-2 px-4 py-2 bg-brand-black text-white font-subheading text-xs font-semibold uppercase tracking-wide hover:bg-brand-red transition-colors">
            <Zap className="w-3.5 h-3.5" /> Connect Stripe
          </a>
        )}
      </div>

      {/* Plan */}
      <div className="mb-6 pb-6 border-b border-brand-grey-dark">
        <h3 className="font-subheading text-sm font-semibold uppercase tracking-widest mb-3">
          Plan
        </h3>
        <div className="flex items-center justify-between">
          <div>
            <p className="font-subheading text-lg font-semibold uppercase">
              {tenant.plan === "paid" ? "Pro ($100/month)" : "Free"}
            </p>
            <p className="font-body text-xs text-brand-black/40 mt-0.5">
              {tenant.platform_fee_pct}% platform fee
            </p>
          </div>
          {tenant.plan === "free" && (
            <a href="/api/decorator/subscription"
              className="px-4 py-2 bg-brand-red text-white font-subheading text-xs font-semibold uppercase tracking-wide hover:bg-brand-red-dark transition-colors">
              Upgrade to Pro
            </a>
          )}
        </div>
      </div>

      {/* Custom domain (paid only) */}
      {tenant.plan === "paid" && (
        <div>
          <h3 className="font-subheading text-sm font-semibold uppercase tracking-widest mb-3">
            Custom Domain
          </h3>
          <p className="font-body text-xs text-brand-black/40 mb-3">
            Add a CNAME record pointing <code>yourshop.com</code> to <code>cname.vercel-dns.com</code>, then enter your domain below.
          </p>
          <div className="flex gap-2">
            <input
              placeholder="yourshop.com"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              className="flex-1 h-11 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
            />
            <button
              onClick={handleSaveDomain}
              disabled={savingDomain}
              className="px-4 py-2 bg-brand-black text-white font-subheading text-xs font-semibold uppercase tracking-wide hover:bg-brand-red transition-colors disabled:opacity-50"
            >
              {savingDomain ? "Saving..." : "Save"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
