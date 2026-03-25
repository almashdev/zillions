"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import type { Tenant, Order, Quote, TenantPricing, PrintMethod } from "@/types/database";
import { useCurrency } from "@/lib/currency/context";
import { format } from "date-fns";
import {
  ShoppingBag, DollarSign, Settings, Palette, BarChart3,
  ExternalLink, Zap, CheckCircle, AlertCircle, Plus, Trash2, Upload, FileText, X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import toast from "react-hot-toast";

type Tab = "orders" | "quotes" | "invoices" | "branding" | "pricing" | "settings";

interface InvoiceLineItem {
  description: string;
  amount: number;
}

interface Invoice {
  id: string;
  client_name: string;
  client_email: string;
  line_items: InvoiceLineItem[];
  notes: string | null;
  total_cad: number;
  status: "unpaid" | "paid";
  payment_method: string | null;
  paid_at: string | null;
  created_at: string;
}

const PAYMENT_METHODS = ["Cash", "Cheque", "E-Transfer", "Credit Card", "Other"];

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
  const { formatPrice } = useCurrency();
  const [activeTab, setActiveTab] = useState<Tab>("orders");

  // Invoices state
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [invoicesLoaded, setInvoicesLoaded] = useState(false);
  const [showCreateInvoice, setShowCreateInvoice] = useState(false);
  const [markPaidId, setMarkPaidId] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState("E-Transfer");
  const [invoiceSubmitting, setInvoiceSubmitting] = useState(false);
  const [invoiceForm, setInvoiceForm] = useState({
    client_name: "", client_email: "", notes: "",
    lineItems: [{ description: "", amount: "" }] as { description: string; amount: string }[],
  });

  const loadInvoices = async () => {
    if (invoicesLoaded) return;
    try {
      const res = await fetch("/api/decorator/invoices");
      const data = await res.json();
      setInvoices(data.invoices ?? []);
    } catch {
      toast.error("Failed to load invoices");
    } finally {
      setInvoicesLoaded(true);
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setInvoiceSubmitting(true);
    try {
      const line_items = invoiceForm.lineItems.map((l) => ({ description: l.description, amount: parseFloat(l.amount) || 0 }));
      const res = await fetch("/api/decorator/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ client_name: invoiceForm.client_name, client_email: invoiceForm.client_email, line_items, notes: invoiceForm.notes }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setInvoices((prev) => [data.invoice, ...prev]);
      setShowCreateInvoice(false);
      setInvoiceForm({ client_name: "", client_email: "", notes: "", lineItems: [{ description: "", amount: "" }] });
      toast.success("Invoice created");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create invoice");
    } finally {
      setInvoiceSubmitting(false);
    }
  };

  const handleMarkPaid = async () => {
    if (!markPaidId) return;
    setInvoiceSubmitting(true);
    try {
      const res = await fetch(`/api/decorator/invoices/${markPaidId}/mark-paid`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payment_method: paymentMethod }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setInvoices((prev) => prev.map((inv) => inv.id === markPaidId ? data.invoice : inv));
      setMarkPaidId(null);
      toast.success("Marked as paid");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to mark paid");
    } finally {
      setInvoiceSubmitting(false);
    }
  };

  // Create Order state
  const [showCreateOrder, setShowCreateOrder] = useState(false);
  const [orderSubmitting, setOrderSubmitting] = useState(false);
  const [orderForm, setOrderForm] = useState({
    customer_name: "", customer_email: "", customer_phone: "", notes: "", total_cad: "",
    items: [{ product_name: "", quantity: "1", print_method: "screen_print", line_total: "" }] as { product_name: string; quantity: string; print_method: string; line_total: string }[],
  });

  const handleCreateOrder = async () => {
    setOrderSubmitting(true);
    try {
      const res = await fetch("/api/decorator/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_name: orderForm.customer_name,
          customer_email: orderForm.customer_email,
          customer_phone: orderForm.customer_phone || null,
          notes: orderForm.notes || null,
          total_cad: orderForm.total_cad,
          items: orderForm.items.map((i) => ({ ...i, quantity: parseInt(i.quantity), line_total: parseFloat(i.line_total) })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success("Order created");
      setShowCreateOrder(false);
      setOrderForm({ customer_name: "", customer_email: "", customer_phone: "", notes: "", total_cad: "", items: [{ product_name: "", quantity: "1", print_method: "screen_print", line_total: "" }] });
      window.location.reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setOrderSubmitting(false);
    }
  };

  // Create Quote state
  const [showCreateQuote, setShowCreateQuote] = useState(false);
  const [quoteSubmitting, setQuoteSubmitting] = useState(false);
  const [quoteForm, setQuoteForm] = useState({
    name: "", email: "", phone: "", product_type: "t-shirt", quantity: "1", method: "screen_print", notes: "", estimated_low: "", estimated_high: "",
  });

  const handleCreateQuote = async () => {
    setQuoteSubmitting(true);
    try {
      const res = await fetch("/api/decorator/quotes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(quoteForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success("Quote created");
      setShowCreateQuote(false);
      setQuoteForm({ name: "", email: "", phone: "", product_type: "t-shirt", quantity: "1", method: "screen_print", notes: "", estimated_low: "", estimated_high: "" });
      window.location.reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setQuoteSubmitting(false);
    }
  };

  const TABS = [
    { id: "orders" as Tab, label: "Orders", icon: ShoppingBag, count: orders.length },
    { id: "quotes" as Tab, label: "Quotes", icon: DollarSign, count: quotes.length },
    { id: "invoices" as Tab, label: "Invoices", icon: FileText, count: null },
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
            { label: "Revenue", value: formatPrice(totalRevenue) },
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
                onClick={() => { setActiveTab(tab.id); if (tab.id === "invoices") loadInvoices(); }}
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
            <div className="flex justify-end mb-4">
              <button
                onClick={() => setShowCreateOrder(true)}
                className="flex items-center gap-2 px-4 py-2 bg-brand-black text-white font-subheading text-xs font-semibold uppercase tracking-wide hover:bg-brand-red transition-colors"
              >
                <Plus className="w-3.5 h-3.5" /> New Order
              </button>
            </div>
            {orders.length === 0 ? (
              <div className="text-center py-16 text-brand-black/40">
                <ShoppingBag className="w-12 h-12 mx-auto mb-4 opacity-30" />
                <p className="font-subheading text-lg uppercase tracking-wide">No orders yet</p>
                <p className="font-body text-sm mt-2">Orders from your storefront will appear here, or create one manually above.</p>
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
                          {formatPrice(Number(order.total_cad))}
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
            <div className="flex justify-end mb-4">
              <button
                onClick={() => setShowCreateQuote(true)}
                className="flex items-center gap-2 px-4 py-2 bg-brand-black text-white font-subheading text-xs font-semibold uppercase tracking-wide hover:bg-brand-red transition-colors"
              >
                <Plus className="w-3.5 h-3.5" /> New Quote
              </button>
            </div>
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
                              {formatPrice(Number(quote.estimated_low))} –{" "}
                              {formatPrice(Number(quote.estimated_high))}
                            </span>
                          ) : "-"}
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

        {/* Invoices tab */}
        {activeTab === "invoices" && (
          <div className="flex flex-col gap-6">
            {/* Stats */}
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {[
                { label: "Total Invoices", value: invoices.length.toString() },
                { label: "Total Invoiced", value: `$${invoices.reduce((s, i) => s + Number(i.total_cad), 0).toFixed(2)}` },
                { label: "Collected", value: `$${invoices.filter((i) => i.status === "paid").reduce((s, i) => s + Number(i.total_cad), 0).toFixed(2)}` },
              ].map((s) => (
                <div key={s.label} className="bg-white border border-brand-grey-dark p-5">
                  <p className="font-body text-xs text-brand-black/40 uppercase tracking-wide">{s.label}</p>
                  <p className="font-display text-3xl tracking-widest mt-1">{s.value}</p>
                </div>
              ))}
            </div>

            <div>
              <button onClick={() => setShowCreateInvoice(true)}
                className="flex items-center gap-2 px-5 py-2.5 bg-brand-red text-white font-subheading text-xs font-semibold uppercase tracking-widest hover:bg-brand-red-dark transition-colors">
                <Plus className="w-4 h-4" /> New Invoice
              </button>
            </div>

            {/* Create form */}
            {showCreateInvoice && (
              <div className="bg-white border border-brand-grey-dark p-6">
                <div className="flex items-center justify-between mb-5">
                  <h2 className="font-display text-2xl tracking-widest">New Invoice</h2>
                  <button onClick={() => setShowCreateInvoice(false)}><X className="w-5 h-5 text-brand-black/40 hover:text-brand-red" /></button>
                </div>
                <form onSubmit={handleCreateInvoice} className="flex flex-col gap-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-1.5">Client Name *</label>
                      <input required className="w-full h-10 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                        value={invoiceForm.client_name} onChange={(e) => setInvoiceForm({ ...invoiceForm, client_name: e.target.value })} />
                    </div>
                    <div>
                      <label className="block font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-1.5">Client Email *</label>
                      <input required type="email" className="w-full h-10 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                        value={invoiceForm.client_email} onChange={(e) => setInvoiceForm({ ...invoiceForm, client_email: e.target.value })} />
                    </div>
                  </div>
                  <div>
                    <label className="block font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-1.5">Line Items *</label>
                    <div className="flex flex-col gap-2">
                      {invoiceForm.lineItems.map((item, i) => (
                        <div key={i} className="flex gap-2 items-center">
                          <input placeholder="Description"
                            className="flex-1 h-10 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                            value={item.description}
                            onChange={(e) => setInvoiceForm((f) => ({ ...f, lineItems: f.lineItems.map((l, idx) => idx === i ? { ...l, description: e.target.value } : l) }))} />
                          <input type="number" step="0.01" min="0" placeholder="Amount CAD"
                            className="w-36 h-10 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                            value={item.amount}
                            onChange={(e) => setInvoiceForm((f) => ({ ...f, lineItems: f.lineItems.map((l, idx) => idx === i ? { ...l, amount: e.target.value } : l) }))} />
                          {invoiceForm.lineItems.length > 1 && (
                            <button type="button" onClick={() => setInvoiceForm((f) => ({ ...f, lineItems: f.lineItems.filter((_, idx) => idx !== i) }))} className="text-brand-black/30 hover:text-brand-red">
                              <X className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      ))}
                      <button type="button" onClick={() => setInvoiceForm((f) => ({ ...f, lineItems: [...f.lineItems, { description: "", amount: "" }] }))}
                        className="flex items-center gap-1 font-subheading text-xs text-brand-red uppercase tracking-wide w-fit">
                        <Plus className="w-3.5 h-3.5" /> Add Line
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-1.5">Notes</label>
                    <textarea rows={2} className="w-full px-3 py-2 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black resize-none"
                      value={invoiceForm.notes} onChange={(e) => setInvoiceForm({ ...invoiceForm, notes: e.target.value })} />
                  </div>
                  <div className="flex gap-3">
                    <button type="submit" disabled={invoiceSubmitting}
                      className="px-6 py-2.5 bg-brand-red text-white font-subheading text-xs font-semibold uppercase tracking-widest hover:bg-brand-red-dark transition-colors disabled:opacity-50">
                      {invoiceSubmitting ? "Creating..." : "Create Invoice"}
                    </button>
                    <button type="button" onClick={() => setShowCreateInvoice(false)}
                      className="px-6 py-2.5 border border-brand-grey-dark font-subheading text-xs font-semibold uppercase tracking-widest hover:border-brand-red transition-colors">
                      Cancel
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* Mark paid modal */}
            {markPaidId && (
              <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 px-4">
                <div className="bg-white p-6 max-w-sm w-full">
                  <h3 className="font-display text-2xl tracking-widest mb-4">Mark as Paid</h3>
                  <p className="font-body text-sm text-brand-black/60 mb-4">Select how this invoice was paid.</p>
                  <label className="block font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-1.5">Payment Method</label>
                  <select className="w-full h-10 px-3 border border-brand-grey-dark font-body text-sm mb-4 focus:outline-none"
                    value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                    {PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}
                  </select>
                  <div className="flex gap-3">
                    <button onClick={handleMarkPaid} disabled={invoiceSubmitting}
                      className="flex-1 py-2.5 bg-green-600 text-white font-subheading text-xs font-semibold uppercase tracking-widest hover:bg-green-700 disabled:opacity-50 transition-colors">
                      {invoiceSubmitting ? "Saving..." : "Confirm Paid"}
                    </button>
                    <button onClick={() => setMarkPaidId(null)}
                      className="flex-1 py-2.5 border border-brand-grey-dark font-subheading text-xs font-semibold uppercase tracking-widest hover:border-brand-red transition-colors">
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Invoice list */}
            {!invoicesLoaded ? (
              <p className="font-body text-sm text-brand-black/40">Loading...</p>
            ) : invoices.length === 0 ? (
              <div className="text-center py-16 text-brand-black/40">
                <FileText className="w-12 h-12 mx-auto mb-4 opacity-30" />
                <p className="font-subheading text-lg uppercase tracking-wide">No invoices yet</p>
                <p className="font-body text-sm mt-2">Create invoices for offline orders paid by cash, cheque, or e-transfer.</p>
              </div>
            ) : (
              <div className="bg-white border border-brand-grey-dark overflow-hidden">
                <table className="w-full">
                  <thead className="bg-brand-grey border-b border-brand-grey-dark">
                    <tr>
                      {["Client", "Email", "Total", "Status", "Date", ""].map((h) => (
                        <th key={h} className="px-4 py-3 text-left font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-grey-dark">
                    {invoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-brand-grey/50 transition-colors">
                        <td className="px-4 py-3 font-body text-sm font-semibold">{inv.client_name}</td>
                        <td className="px-4 py-3 font-body text-sm text-brand-black/60">{inv.client_email}</td>
                        <td className="px-4 py-3 font-body text-sm">${Number(inv.total_cad).toFixed(2)}</td>
                        <td className="px-4 py-3">
                          {inv.status === "paid" ? (
                            <span className="flex items-center gap-1 font-subheading text-xs font-semibold text-green-700 uppercase">
                              <CheckCircle className="w-3.5 h-3.5" /> Paid{inv.payment_method ? ` (${inv.payment_method})` : ""}
                            </span>
                          ) : (
                            <span className="font-subheading text-xs font-semibold text-amber-600 uppercase">Unpaid</span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-body text-xs text-brand-black/40">{format(new Date(inv.created_at), "MMM d, yyyy")}</td>
                        <td className="px-4 py-3">
                          {inv.status !== "paid" && (
                            <button onClick={() => setMarkPaidId(inv.id)}
                              className="px-3 py-1.5 bg-green-600 text-white font-subheading text-xs font-semibold uppercase tracking-wide hover:bg-green-700 transition-colors">
                              Mark Paid
                            </button>
                          )}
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
          <PricingTab />
        )}
      </div>

      {/* Create Order Modal */}
      {showCreateOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 overflow-y-auto">
          <div className="bg-white w-full max-w-lg my-8">
            <div className="flex items-center justify-between px-6 py-4 border-b border-brand-grey-dark">
              <h2 className="font-display text-2xl tracking-widest">New Order</h2>
              <button onClick={() => setShowCreateOrder(false)}><X className="w-5 h-5 text-brand-black/40 hover:text-brand-black" /></button>
            </div>
            <div className="px-6 py-5 flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: "Customer Name", field: "customer_name", type: "text" },
                  { label: "Email", field: "customer_email", type: "email" },
                  { label: "Phone", field: "customer_phone", type: "tel" },
                  { label: "Total ($)", field: "total_cad", type: "number" },
                ].map((f) => (
                  <div key={f.field}>
                    <label className="block font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-1">{f.label}</label>
                    <input type={f.type} step={f.type === "number" ? "0.01" : undefined}
                      className="w-full h-9 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none"
                      value={orderForm[f.field as keyof typeof orderForm] as string}
                      onChange={(e) => setOrderForm({ ...orderForm, [f.field]: e.target.value })} />
                  </div>
                ))}
              </div>

              <div>
                <label className="block font-subheading text-xs font-semibold uppercase tracking-widests text-brand-black/40 mb-1">Notes</label>
                <textarea rows={2} className="w-full px-3 py-2 border border-brand-grey-dark font-body text-sm focus:outline-none resize-none"
                  value={orderForm.notes} onChange={(e) => setOrderForm({ ...orderForm, notes: e.target.value })} />
              </div>

              <div>
                <p className="font-subheading text-xs font-semibold uppercase tracking-widests text-brand-black/40 mb-2">Line Items</p>
                {orderForm.items.map((item, idx) => (
                  <div key={idx} className="grid grid-cols-4 gap-2 mb-2">
                    <input placeholder="Item description" className="col-span-2 h-9 px-2 border border-brand-grey-dark font-body text-xs focus:outline-none"
                      value={item.product_name} onChange={(e) => {
                        const items = [...orderForm.items]; items[idx] = { ...items[idx], product_name: e.target.value };
                        setOrderForm({ ...orderForm, items });
                      }} />
                    <input type="number" placeholder="Qty" className="h-9 px-2 border border-brand-grey-dark font-body text-xs focus:outline-none"
                      value={item.quantity} onChange={(e) => {
                        const items = [...orderForm.items]; items[idx] = { ...items[idx], quantity: e.target.value };
                        setOrderForm({ ...orderForm, items });
                      }} />
                    <input type="number" step="0.01" placeholder="Total $" className="h-9 px-2 border border-brand-grey-dark font-body text-xs focus:outline-none"
                      value={item.line_total} onChange={(e) => {
                        const items = [...orderForm.items]; items[idx] = { ...items[idx], line_total: e.target.value };
                        setOrderForm({ ...orderForm, items });
                      }} />
                  </div>
                ))}
                <button onClick={() => setOrderForm({ ...orderForm, items: [...orderForm.items, { product_name: "", quantity: "1", print_method: "screen_print", line_total: "" }] })}
                  className="font-subheading text-xs text-brand-black/40 hover:text-brand-red uppercase tracking-wide">
                  + Add Item
                </button>
              </div>

              <div className="flex gap-3 mt-2">
                <button onClick={handleCreateOrder} disabled={orderSubmitting}
                  className="flex-1 py-3 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widests text-sm hover:bg-brand-red-dark disabled:opacity-50 transition-colors">
                  {orderSubmitting ? "Creating..." : "Create Order"}
                </button>
                <button onClick={() => setShowCreateOrder(false)}
                  className="px-5 py-3 border border-brand-grey-dark font-subheading text-sm font-semibold uppercase tracking-wide hover:border-brand-red hover:text-brand-red transition-colors">
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Quote Modal */}
      {showCreateQuote && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 overflow-y-auto">
          <div className="bg-white w-full max-w-lg my-8">
            <div className="flex items-center justify-between px-6 py-4 border-b border-brand-grey-dark">
              <h2 className="font-display text-2xl tracking-widest">New Quote</h2>
              <button onClick={() => setShowCreateQuote(false)}><X className="w-5 h-5 text-brand-black/40 hover:text-brand-black" /></button>
            </div>
            <div className="px-6 py-5 flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: "Customer Name", field: "name", type: "text" },
                  { label: "Email", field: "email", type: "email" },
                  { label: "Phone", field: "phone", type: "tel" },
                  { label: "Quantity", field: "quantity", type: "number" },
                ].map((f) => (
                  <div key={f.field}>
                    <label className="block font-subheading text-xs font-semibold uppercase tracking-widests text-brand-black/40 mb-1">{f.label}</label>
                    <input type={f.type}
                      className="w-full h-9 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none"
                      value={quoteForm[f.field as keyof typeof quoteForm]}
                      onChange={(e) => setQuoteForm({ ...quoteForm, [f.field]: e.target.value })} />
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-subheading text-xs font-semibold uppercase tracking-widests text-brand-black/40 mb-1">Product Type</label>
                  <select className="w-full h-9 px-2 border border-brand-grey-dark font-body text-sm bg-white focus:outline-none"
                    value={quoteForm.product_type} onChange={(e) => setQuoteForm({ ...quoteForm, product_type: e.target.value })}>
                    {["t-shirt", "hoodie", "crewneck", "hat-snapback", "hat-fitted", "tote-bag", "long-sleeve", "polo", "jacket", "promo"].map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-subheading text-xs font-semibold uppercase tracking-widests text-brand-black/40 mb-1">Method</label>
                  <select className="w-full h-9 px-2 border border-brand-grey-dark font-body text-sm bg-white focus:outline-none"
                    value={quoteForm.method} onChange={(e) => setQuoteForm({ ...quoteForm, method: e.target.value })}>
                    <option value="screen_print">Screen Print</option>
                    <option value="embroidery">Embroidery</option>
                    <option value="dtf">DTF</option>
                    <option value="dtg">DTG</option>
                  </select>
                </div>
                <div>
                  <label className="block font-subheading text-xs font-semibold uppercase tracking-widests text-brand-black/40 mb-1">Est. Low ($)</label>
                  <input type="number" step="0.01" className="w-full h-9 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none"
                    value={quoteForm.estimated_low} onChange={(e) => setQuoteForm({ ...quoteForm, estimated_low: e.target.value })} />
                </div>
                <div>
                  <label className="block font-subheading text-xs font-semibold uppercase tracking-widests text-brand-black/40 mb-1">Est. High ($)</label>
                  <input type="number" step="0.01" className="w-full h-9 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none"
                    value={quoteForm.estimated_high} onChange={(e) => setQuoteForm({ ...quoteForm, estimated_high: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="block font-subheading text-xs font-semibold uppercase tracking-widests text-brand-black/40 mb-1">Notes</label>
                <textarea rows={2} className="w-full px-3 py-2 border border-brand-grey-dark font-body text-sm focus:outline-none resize-none"
                  value={quoteForm.notes} onChange={(e) => setQuoteForm({ ...quoteForm, notes: e.target.value })} />
              </div>
              <div className="flex gap-3 mt-2">
                <button onClick={handleCreateQuote} disabled={quoteSubmitting}
                  className="flex-1 py-3 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widests text-sm hover:bg-brand-red-dark disabled:opacity-50 transition-colors">
                  {quoteSubmitting ? "Creating..." : "Create Quote"}
                </button>
                <button onClick={() => setShowCreateQuote(false)}
                  className="px-5 py-3 border border-brand-grey-dark font-subheading text-sm font-semibold uppercase tracking-wide hover:border-brand-red hover:text-brand-red transition-colors">
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function BrandingTab({ tenant }: { tenant: Tenant }) {
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [name, setName] = useState(tenant.name);
  const [logoUrl, setLogoUrl] = useState(tenant.logo_url ?? "");
  const [primaryColor, setPrimaryColor] = useState(
    (tenant.brand_colors as { primary: string }).primary ?? "#cc0000"
  );

  const handleLogoUpload = async (file: File) => {
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("tenantId", tenant.id);
      const res = await fetch("/api/upload", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setLogoUrl(data.url);
      toast.success("Logo uploaded!");
    } catch {
      toast.error("Logo upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/decorator/update-branding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          logoUrl: logoUrl || null,
          brandColors: { primary: primaryColor, secondary: "#0a0a0a" },
        }),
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

        {/* Logo upload */}
        <div>
          <label className="block label-red mb-1.5">Logo</label>
          {logoUrl && (
            <div className="mb-2 p-3 border border-brand-grey-dark bg-brand-grey inline-flex">
              <Image src={logoUrl} alt="Logo preview" width={120} height={40} className="h-10 w-auto object-contain" />
            </div>
          )}
          <div className="flex gap-2">
            <label className={cn(
              "flex items-center gap-2 px-4 py-2 border border-brand-grey-dark font-subheading text-xs font-semibold uppercase tracking-wide cursor-pointer hover:border-brand-red hover:text-brand-red transition-colors",
              uploading && "opacity-50 pointer-events-none"
            )}>
              <Upload className="w-3.5 h-3.5" />
              {uploading ? "Uploading..." : "Upload Logo"}
              <input type="file" accept="image/*,.svg" className="hidden"
                onChange={(e) => e.target.files?.[0] && handleLogoUpload(e.target.files[0])} />
            </label>
            {logoUrl && (
              <button onClick={() => setLogoUrl("")}
                className="px-3 py-2 border border-brand-grey-dark text-brand-black/40 hover:border-brand-red hover:text-brand-red transition-colors">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <p className="font-body text-xs text-brand-black/40 mt-1">PNG, SVG, or JPG. Displayed in your store header.</p>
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
            Connected: {tenant.stripe_account_id}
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
              {tenant.plan === "paid" ? "Pro ($150/month)" : "Free"}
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

// ─── Pricing Tab ──────────────────────────────────────────────────────────────

const METHODS: { value: PrintMethod; label: string }[] = [
  { value: "screen_print", label: "Screen Print" },
  { value: "embroidery", label: "Embroidery" },
  { value: "dtf", label: "DTF" },
  { value: "dtg", label: "DTG" },
];

const QTY_TIERS = [
  { min: 1, max: 23 },
  { min: 24, max: 49 },
  { min: 50, max: 99 },
  { min: 100, max: 249 },
  { min: 250, max: 499 },
  { min: 500, max: null },
];

function PricingTab() {
  const [rows, setRows] = useState<TenantPricing[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeMethod, setActiveMethod] = useState<PrintMethod>("screen_print");
  const [adding, setAdding] = useState(false);
  const [newRow, setNewRow] = useState({
    qty_tier_min: 1, qty_tier_max: 23, color_count: 1, stitch_count: 5000, price_per_piece: "", setup_fee: "",
  });

  useEffect(() => {
    fetch("/api/decorator/pricing")
      .then((r) => r.json())
      .then((d) => setRows(d.rows ?? []))
      .catch(() => toast.error("Failed to load pricing"))
      .finally(() => setLoading(false));
  }, []);

  const methodRows = rows.filter((r) => r.method === activeMethod);

  const handleAdd = async () => {
    if (!newRow.price_per_piece) return toast.error("Enter a price");
    try {
      const body: Record<string, unknown> = {
        method: activeMethod,
        qty_tier_min: newRow.qty_tier_min,
        qty_tier_max: newRow.qty_tier_max,
        price_per_piece: parseFloat(newRow.price_per_piece),
        setup_fee: parseFloat(newRow.setup_fee || "0"),
      };
      if (activeMethod === "screen_print") body.color_count = newRow.color_count;
      if (activeMethod === "embroidery") body.stitch_count = newRow.stitch_count;

      const res = await fetch("/api/decorator/pricing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error("Failed");
      const updated = await fetch("/api/decorator/pricing").then((r) => r.json());
      setRows(updated.rows ?? []);
      setAdding(false);
      toast.success("Pricing saved");
    } catch {
      toast.error("Failed to save");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await fetch("/api/decorator/pricing", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      setRows((prev) => prev.filter((r) => r.id !== id));
      toast.success("Removed");
    } catch {
      toast.error("Failed to remove");
    }
  };

  return (
    <div className="bg-white border border-brand-grey-dark p-6">
      <div className="flex items-start justify-between mb-6">
        <div>
          <h2 className="font-display text-3xl tracking-widest mb-1">Custom Pricing</h2>
          <p className="font-body text-sm text-brand-black/50">
            Override Zillions base rates. Your customers only see your prices.
          </p>
        </div>
      </div>

      {/* Method tabs */}
      <div className="flex gap-1 mb-6 border-b border-brand-grey-dark">
        {METHODS.map((m) => (
          <button key={m.value} onClick={() => setActiveMethod(m.value)}
            className={cn("px-4 py-2 font-subheading text-xs font-semibold uppercase tracking-wide border-b-2 transition-colors -mb-px",
              activeMethod === m.value ? "border-brand-red text-brand-red" : "border-transparent text-brand-black/50 hover:text-brand-black"
            )}>
            {m.label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="font-body text-sm text-brand-black/40 py-8 text-center">Loading...</p>
      ) : (
        <>
          {/* Rows table */}
          {methodRows.length > 0 ? (
            <div className="overflow-x-auto mb-4">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-brand-grey">
                    <th className="text-left px-3 py-2 font-subheading text-xs uppercase tracking-wide">Qty Range</th>
                    {activeMethod === "screen_print" && <th className="px-3 py-2 font-subheading text-xs uppercase tracking-wide">Colours</th>}
                    {activeMethod === "embroidery" && <th className="px-3 py-2 font-subheading text-xs uppercase tracking-wide">Stitches</th>}
                    <th className="px-3 py-2 font-subheading text-xs uppercase tracking-wide">$/Piece</th>
                    <th className="px-3 py-2 font-subheading text-xs uppercase tracking-wide">Setup Fee</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {methodRows.map((row) => (
                    <tr key={row.id} className="border-t border-brand-grey-dark">
                      <td className="px-3 py-2 font-body">{row.qty_tier_min}–{row.qty_tier_max ?? "+"}</td>
                      {activeMethod === "screen_print" && <td className="px-3 py-2 font-body text-center">{row.color_count}</td>}
                      {activeMethod === "embroidery" && <td className="px-3 py-2 font-body text-center">{row.stitch_count?.toLocaleString()}</td>}
                      <td className="px-3 py-2 font-body text-center">${row.price_per_piece.toFixed(2)}</td>
                      <td className="px-3 py-2 font-body text-center">${row.setup_fee.toFixed(2)}</td>
                      <td className="px-3 py-2 text-right">
                        <button onClick={() => handleDelete(row.id)} className="text-brand-black/30 hover:text-brand-red transition-colors">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="font-body text-sm text-brand-black/40 py-4 mb-4">
              No custom rates set for {activeMethod.replace("_", " ")}. Zillions base rates apply.
            </p>
          )}

          {/* Add row form */}
          {adding ? (
            <div className="border border-brand-grey-dark p-4 flex flex-col gap-3">
              <p className="font-subheading text-xs font-semibold uppercase tracking-widest">Add Override</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>
                  <label className="block label-red mb-1">Qty Min</label>
                  <select className="w-full h-9 px-2 border border-brand-grey-dark font-body text-xs bg-white"
                    value={newRow.qty_tier_min}
                    onChange={(e) => {
                      const tier = QTY_TIERS.find((t) => t.min === parseInt(e.target.value));
                      setNewRow({ ...newRow, qty_tier_min: tier?.min ?? 1, qty_tier_max: tier?.max ?? 23 });
                    }}>
                    {QTY_TIERS.map((t) => (
                      <option key={t.min} value={t.min}>{t.min}–{t.max ?? "+"}</option>
                    ))}
                  </select>
                </div>
                {activeMethod === "screen_print" && (
                  <div>
                    <label className="block label-red mb-1">Colours</label>
                    <select className="w-full h-9 px-2 border border-brand-grey-dark font-body text-xs bg-white"
                      value={newRow.color_count}
                      onChange={(e) => setNewRow({ ...newRow, color_count: parseInt(e.target.value) })}>
                      {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </div>
                )}
                {activeMethod === "embroidery" && (
                  <div>
                    <label className="block label-red mb-1">Stitches</label>
                    <select className="w-full h-9 px-2 border border-brand-grey-dark font-body text-xs bg-white"
                      value={newRow.stitch_count}
                      onChange={(e) => setNewRow({ ...newRow, stitch_count: parseInt(e.target.value) })}>
                      {[5000, 6000, 7000, 8000, 9000, 10000].map((s) => <option key={s} value={s}>{s.toLocaleString()}</option>)}
                    </select>
                  </div>
                )}
                <div>
                  <label className="block label-red mb-1">$/Piece</label>
                  <input type="number" step="0.01" min="0" placeholder="0.00"
                    className="w-full h-9 px-2 border border-brand-grey-dark font-body text-xs focus:outline-none"
                    value={newRow.price_per_piece}
                    onChange={(e) => setNewRow({ ...newRow, price_per_piece: e.target.value })} />
                </div>
                <div>
                  <label className="block label-red mb-1">Setup Fee</label>
                  <input type="number" step="0.01" min="0" placeholder="0.00"
                    className="w-full h-9 px-2 border border-brand-grey-dark font-body text-xs focus:outline-none"
                    value={newRow.setup_fee}
                    onChange={(e) => setNewRow({ ...newRow, setup_fee: e.target.value })} />
                </div>
              </div>
              <div className="flex gap-2">
                <button onClick={handleAdd}
                  className="px-4 py-2 bg-brand-red text-white font-subheading text-xs font-semibold uppercase tracking-wide hover:bg-brand-red-dark transition-colors">
                  Save
                </button>
                <button onClick={() => setAdding(false)}
                  className="px-4 py-2 border border-brand-grey-dark font-subheading text-xs font-semibold uppercase tracking-wide hover:border-brand-red hover:text-brand-red transition-colors">
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button onClick={() => setAdding(true)}
              className="flex items-center gap-2 px-4 py-2 border border-dashed border-brand-grey-dark font-subheading text-xs font-semibold uppercase tracking-wide hover:border-brand-red hover:text-brand-red transition-colors">
              <Plus className="w-3.5 h-3.5" /> Add Rate Override
            </button>
          )}
        </>
      )}
    </div>
  );
}
