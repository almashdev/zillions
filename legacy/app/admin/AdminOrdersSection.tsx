"use client";

import { useState } from "react";
import { format } from "date-fns";
import { formatCADFromDollars } from "@/lib/utils";
import type { Order, Tenant, OrderStatus } from "@/types/database";
import { ExternalLink, ChevronDown, Plus, X } from "lucide-react";
import toast from "react-hot-toast";

const ORDER_STATUSES: OrderStatus[] = [
  "pending", "confirmed", "in_production", "shipped", "delivered", "cancelled", "refunded"
];

const STATUS_COLORS: Record<OrderStatus, string> = {
  pending: "bg-yellow-100 text-yellow-800",
  confirmed: "bg-blue-100 text-blue-800",
  in_production: "bg-purple-100 text-purple-800",
  shipped: "bg-indigo-100 text-indigo-800",
  delivered: "bg-green-100 text-green-800",
  cancelled: "bg-red-100 text-red-800",
  refunded: "bg-gray-100 text-gray-700",
};

interface OrderWithItems extends Order {
  order_items?: Array<{
    id: string;
    product_name: string;
    print_method: string;
    quantity: number;
    line_total: number;
    canvas_render_url: string | null;
    design_file_url: string | null;
  }>;
}

interface Props {
  orders: OrderWithItems[];
  tenants: Tenant[];
  zillionsTenantId: string;
}

export function AdminOrdersSection({ orders: initialOrders, tenants, zillionsTenantId }: Props) {
  const [orders, setOrders] = useState(initialOrders);
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showCreateOrder, setShowCreateOrder] = useState(false);
  const [showCreateQuote, setShowCreateQuote] = useState(false);
  const [creating, setCreating] = useState(false);
  const [orderForm, setOrderForm] = useState({
    tenant_id: zillionsTenantId,
    customer_name: "", customer_email: "", customer_phone: "", notes: "", total_cad: "",
    items: [{ product_name: "", quantity: "1", line_total: "" }] as { product_name: string; quantity: string; line_total: string }[],
  });
  const [quoteForm, setQuoteForm] = useState({
    tenant_id: zillionsTenantId,
    name: "", email: "", phone: "", product_type: "t-shirt", quantity: "1", method: "screen_print", notes: "", estimated_low: "", estimated_high: "",
  });

  const decorators = tenants.filter((t) => !t.is_active || t.id !== zillionsTenantId);

  const handleCreateOrder = async () => {
    setCreating(true);
    try {
      const res = await fetch("/api/admin/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...orderForm,
          items: orderForm.items.map((i) => ({ ...i, quantity: parseInt(i.quantity), line_total: parseFloat(i.line_total) })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success("Order created");
      setShowCreateOrder(false);
      window.location.reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setCreating(false);
    }
  };

  const handleCreateQuote = async () => {
    setCreating(true);
    try {
      const res = await fetch("/api/admin/quotes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(quoteForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success("Quote created");
      setShowCreateQuote(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setCreating(false);
    }
  };

  const filtered = filterStatus === "all"
    ? orders
    : orders.filter((o) => o.status === filterStatus);

  const updateOrder = async (id: string, patch: Record<string, unknown>) => {
    const res = await fetch(`/api/admin/orders/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      toast.error("Failed to update order");
      return false;
    }
    setOrders((prev) => prev.map((o) => o.id === id ? { ...o, ...patch } : o));
    toast.success("Order updated");
    return true;
  };

  const tenantName = (tenantId: string) => {
    if (tenantId === zillionsTenantId) return "Zillions";
    return tenants.find((t) => t.id === tenantId)?.name ?? tenantId.slice(0, 8);
  };

  return (
    <section>
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-display text-3xl tracking-widest">Orders</h2>
        <div className="flex items-center gap-2">
          <button onClick={() => setShowCreateQuote(true)}
            className="flex items-center gap-1.5 px-3 py-2 border border-brand-grey-dark font-subheading text-xs font-semibold uppercase tracking-wide hover:border-brand-red hover:text-brand-red transition-colors">
            <Plus className="w-3.5 h-3.5" /> New Quote
          </button>
          <button onClick={() => setShowCreateOrder(true)}
            className="flex items-center gap-1.5 px-3 py-2 bg-brand-black text-white font-subheading text-xs font-semibold uppercase tracking-wide hover:bg-brand-red transition-colors">
            <Plus className="w-3.5 h-3.5" /> New Order
          </button>
          <select
            className="h-9 px-3 border border-brand-grey-dark font-subheading text-xs font-semibold uppercase tracking-wide bg-white focus:outline-none"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
          >
            <option value="all">All Statuses</option>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>{s.replace("_", " ")}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="bg-white border border-brand-grey-dark overflow-hidden">
        <table className="w-full">
          <thead className="bg-brand-grey border-b border-brand-grey-dark">
            <tr>
              {["Order", "Customer", "Storefront / Decorator", "Total", "Status", "Date", ""].map((h) => (
                <th key={h} className="px-4 py-3 text-left font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-brand-grey-dark">
            {filtered.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center font-body text-sm text-brand-black/40">No orders found.</td>
              </tr>
            )}
            {filtered.map((order) => (
              <>
                <tr key={order.id} className="hover:bg-brand-grey/30 transition-colors">
                  <td className="px-4 py-3 font-body text-xs text-brand-black/50 font-mono">
                    #{order.id.slice(0, 8).toUpperCase()}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-body text-sm font-semibold">{order.customer_name}</p>
                    <p className="font-body text-xs text-brand-black/40">{order.customer_email}</p>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      className="h-8 px-2 border border-brand-grey-dark font-body text-xs bg-white focus:outline-none focus:border-brand-black"
                      value={order.tenant_id}
                      onChange={(e) => updateOrder(order.id, { tenant_id: e.target.value })}
                    >
                      <option value={zillionsTenantId}>Zillions (unassigned)</option>
                      {tenants
                        .filter((t) => t.id !== zillionsTenantId)
                        .map((t) => (
                          <option key={t.id} value={t.id}>{t.name}</option>
                        ))}
                    </select>
                  </td>
                  <td className="px-4 py-3 font-body text-sm font-semibold">
                    {formatCADFromDollars(order.total_cad)}
                  </td>
                  <td className="px-4 py-3">
                    <select
                      className={`h-8 px-2 border-0 font-subheading text-xs font-semibold uppercase tracking-wide focus:outline-none rounded ${STATUS_COLORS[order.status]}`}
                      value={order.status}
                      onChange={(e) => updateOrder(order.id, { status: e.target.value })}
                    >
                      {ORDER_STATUSES.map((s) => (
                        <option key={s} value={s}>{s.replace("_", " ")}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3 font-body text-xs text-brand-black/40">
                    {format(new Date(order.created_at), "MMM d, yyyy")}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => setExpandedId(expandedId === order.id ? null : order.id)}
                      className="text-brand-black/30 hover:text-brand-black transition-colors"
                    >
                      <ChevronDown className={`w-4 h-4 transition-transform ${expandedId === order.id ? "rotate-180" : ""}`} />
                    </button>
                  </td>
                </tr>
                {expandedId === order.id && (
                  <tr key={`${order.id}-detail`} className="bg-brand-grey/40">
                    <td colSpan={7} className="px-6 py-4">
                      <div className="flex flex-col gap-3">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                          <div>
                            <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-1">Speed</p>
                            <p className="font-body capitalize">{order.speed_tier}</p>
                          </div>
                          <div>
                            <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-1">Delivery</p>
                            <p className="font-body">{format(new Date(order.expected_delivery_date), "MMM d, yyyy")}</p>
                          </div>
                          <div>
                            <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-1">Ship To</p>
                            <p className="font-body">{order.shipping_address?.city}, {order.shipping_address?.province}</p>
                          </div>
                          <div>
                            <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-1">Assigned</p>
                            <p className="font-body">{tenantName(order.tenant_id)}</p>
                          </div>
                        </div>
                        {order.order_items && order.order_items.length > 0 && (
                          <div>
                            <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-2">Items &amp; Artwork</p>
                            <div className="flex flex-col gap-2">
                              {order.order_items.map((item) => (
                                <div key={item.id} className="flex items-center justify-between bg-white border border-brand-grey-dark px-3 py-2">
                                  <div>
                                    <span className="font-body text-sm font-semibold">{item.product_name}</span>
                                    <span className="ml-2 font-body text-xs text-brand-black/40">
                                      {item.print_method.replace("_", " ")} &bull; qty {item.quantity} &bull; {formatCADFromDollars(item.line_total)}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    {item.canvas_render_url && (
                                      <a
                                        href={item.canvas_render_url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="flex items-center gap-1 font-subheading text-xs font-semibold uppercase tracking-wide text-brand-red hover:underline"
                                      >
                                        <ExternalLink className="w-3 h-3" /> Render
                                      </a>
                                    )}
                                    {item.design_file_url && (
                                      <a
                                        href={item.design_file_url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="flex items-center gap-1 font-subheading text-xs font-semibold uppercase tracking-wide text-brand-black/50 hover:text-brand-red hover:underline"
                                      >
                                        <ExternalLink className="w-3 h-3" /> File
                                      </a>
                                    )}
                                    {!item.canvas_render_url && !item.design_file_url && (
                                      <span className="font-body text-xs text-brand-black/30">No artwork</span>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        {order.notes && (
                          <div>
                            <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-1">Notes</p>
                            <p className="font-body text-sm">{order.notes}</p>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                )}
              </>
            ))}
          </tbody>
        </table>
      </div>

      {/* Create Order Modal */}
      {showCreateOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 overflow-y-auto">
          <div className="bg-white w-full max-w-lg my-8">
            <div className="flex items-center justify-between px-6 py-4 border-b border-brand-grey-dark">
              <h2 className="font-display text-2xl tracking-widest">New Order</h2>
              <button onClick={() => setShowCreateOrder(false)}><X className="w-5 h-5 text-brand-black/40" /></button>
            </div>
            <div className="px-6 py-5 flex flex-col gap-4">
              <div>
                <label className="block font-subheading text-xs font-semibold uppercase tracking-widests text-brand-black/40 mb-1">Storefront</label>
                <select className="w-full h-9 px-2 border border-brand-grey-dark font-body text-sm bg-white focus:outline-none"
                  value={orderForm.tenant_id} onChange={(e) => setOrderForm({ ...orderForm, tenant_id: e.target.value })}>
                  {tenants.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: "Customer Name", field: "customer_name" },
                  { label: "Email", field: "customer_email" },
                  { label: "Phone", field: "customer_phone" },
                  { label: "Total ($)", field: "total_cad" },
                ].map((f) => (
                  <div key={f.field}>
                    <label className="block font-subheading text-xs font-semibold uppercase tracking-widests text-brand-black/40 mb-1">{f.label}</label>
                    <input type={f.field === "total_cad" ? "number" : "text"} step={f.field === "total_cad" ? "0.01" : undefined}
                      className="w-full h-9 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none"
                      value={orderForm[f.field as keyof typeof orderForm] as string}
                      onChange={(e) => setOrderForm({ ...orderForm, [f.field]: e.target.value })} />
                  </div>
                ))}
              </div>
              <div>
                <label className="block font-subheading text-xs font-semibold uppercase tracking-widests text-brand-black/40 mb-2">Line Items</label>
                {orderForm.items.map((item, idx) => (
                  <div key={idx} className="grid grid-cols-4 gap-2 mb-2">
                    <input placeholder="Description" className="col-span-2 h-9 px-2 border border-brand-grey-dark font-body text-xs focus:outline-none"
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
                <button onClick={() => setOrderForm({ ...orderForm, items: [...orderForm.items, { product_name: "", quantity: "1", line_total: "" }] })}
                  className="font-subheading text-xs text-brand-black/40 hover:text-brand-red uppercase tracking-wide">+ Add Item</button>
              </div>
              <div>
                <label className="block font-subheading text-xs font-semibold uppercase tracking-widests text-brand-black/40 mb-1">Notes</label>
                <textarea rows={2} className="w-full px-3 py-2 border border-brand-grey-dark font-body text-sm focus:outline-none resize-none"
                  value={orderForm.notes} onChange={(e) => setOrderForm({ ...orderForm, notes: e.target.value })} />
              </div>
              <div className="flex gap-3">
                <button onClick={handleCreateOrder} disabled={creating}
                  className="flex-1 py-3 bg-brand-red text-white font-subheading text-sm font-semibold uppercase tracking-widests hover:bg-brand-red-dark disabled:opacity-50 transition-colors">
                  {creating ? "Creating..." : "Create Order"}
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
              <button onClick={() => setShowCreateQuote(false)}><X className="w-5 h-5 text-brand-black/40" /></button>
            </div>
            <div className="px-6 py-5 flex flex-col gap-4">
              <div>
                <label className="block font-subheading text-xs font-semibold uppercase tracking-widests text-brand-black/40 mb-1">Storefront</label>
                <select className="w-full h-9 px-2 border border-brand-grey-dark font-body text-sm bg-white focus:outline-none"
                  value={quoteForm.tenant_id} onChange={(e) => setQuoteForm({ ...quoteForm, tenant_id: e.target.value })}>
                  {tenants.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: "Customer Name", field: "name" },
                  { label: "Email", field: "email" },
                  { label: "Phone", field: "phone" },
                  { label: "Quantity", field: "quantity" },
                ].map((f) => (
                  <div key={f.field}>
                    <label className="block font-subheading text-xs font-semibold uppercase tracking-widests text-brand-black/40 mb-1">{f.label}</label>
                    <input type={f.field === "quantity" ? "number" : "text"}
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
              <div className="flex gap-3">
                <button onClick={handleCreateQuote} disabled={creating}
                  className="flex-1 py-3 bg-brand-red text-white font-subheading text-sm font-semibold uppercase tracking-widests hover:bg-brand-red-dark disabled:opacity-50 transition-colors">
                  {creating ? "Creating..." : "Create Quote"}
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
    </section>
  );
}
