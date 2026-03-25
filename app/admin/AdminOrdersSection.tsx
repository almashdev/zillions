"use client";

import { useState } from "react";
import { format } from "date-fns";
import { formatCADFromDollars } from "@/lib/utils";
import type { Order, Tenant, OrderStatus } from "@/types/database";
import { ExternalLink, ChevronDown } from "lucide-react";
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

  const decorators = tenants.filter((t) => !t.is_active || t.id !== zillionsTenantId);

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
    </section>
  );
}
