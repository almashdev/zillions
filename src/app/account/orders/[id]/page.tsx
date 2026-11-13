"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { StorefrontLayout } from "@/components/layout/StorefrontLayout";
import type { Order, OrderItem, OrderStatus, PrintMethod, PrintLocation } from "@/types/database";

type OrderWithItems = Order & { order_items: OrderItem[] };

function statusBadge(status: OrderStatus): { label: string; className: string } {
  switch (status) {
    case "pending":
      return { label: "Pending", className: "bg-yellow-100 text-yellow-800" };
    case "confirmed":
      return { label: "Confirmed", className: "bg-blue-100 text-blue-800" };
    case "in_production":
      return { label: "In Production", className: "bg-orange-100 text-orange-800" };
    case "shipped":
      return { label: "Shipped", className: "bg-purple-100 text-purple-800" };
    case "delivered":
      return { label: "Delivered", className: "bg-green-100 text-green-800" };
    case "cancelled":
      return { label: "Cancelled", className: "bg-gray-100 text-gray-500" };
    case "refunded":
      return { label: "Refunded", className: "bg-gray-100 text-gray-500" };
    default:
      return { label: status, className: "bg-gray-100 text-gray-500" };
  }
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-CA", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatCad(amount: number): string {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "CAD",
  }).format(amount);
}

function formatMethod(method: PrintMethod): string {
  switch (method) {
    case "screen_print":
      return "Screen Print";
    case "embroidery":
      return "Embroidery";
    case "dtf":
      return "DTF";
    case "dtg":
      return "DTG";
    default:
      return method;
  }
}

function formatLocations(locations: PrintLocation[]): string {
  const labels: Record<PrintLocation, string> = {
    front: "Front",
    back: "Back",
    left_chest: "Left Chest",
    right_chest: "Right Chest",
    left_sleeve: "Left Sleeve",
    right_sleeve: "Right Sleeve",
    hood: "Hood",
    under_brim: "Under Brim",
  };
  return locations.map((l) => labels[l] ?? l).join(", ");
}

function formatSpeedTier(tier: string): string {
  switch (tier) {
    case "economy":
      return "Economy";
    case "standard":
      return "Standard";
    case "rush":
      return "Rush";
    default:
      return tier;
  }
}

export default function OrderDetailPage() {
  const params = useParams<{ id: string }>();
  const orderId = params.id;

  const [order, setOrder] = useState<OrderWithItems | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!orderId) return;

    async function fetchOrder() {
      try {
        const res = await fetch(`/api/account/orders/${orderId}`);
        if (res.status === 401) {
          setError("You must be signed in to view this order.");
          return;
        }
        if (res.status === 403) {
          setError("You do not have permission to view this order.");
          return;
        }
        if (res.status === 404) {
          setError("Order not found.");
          return;
        }
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          setError(body.error ?? "Failed to load order.");
          return;
        }
        const data = await res.json();
        setOrder(data.order);
      } catch {
        setError("Failed to load order. Please try again.");
      } finally {
        setLoading(false);
      }
    }

    fetchOrder();
  }, [orderId]);

  const shortId = orderId ? orderId.slice(-8).toUpperCase() : "";

  return (
    <StorefrontLayout>
      <div className="bg-brand-black px-6 py-10">
        <div className="max-w-4xl mx-auto w-full">
          <Link
            href="/account/orders"
            className="inline-flex items-center gap-2 font-subheading text-xs uppercase tracking-widest text-white/50 hover:text-white transition-colors mb-6"
          >
            <span aria-hidden="true">&larr;</span>
            Back to Orders
          </Link>
          <p className="label-red font-subheading text-xs uppercase tracking-widest mb-2">
            Order Detail
          </p>
          <h1 className="font-display text-4xl text-white tracking-widest">
            #{shortId}
          </h1>
        </div>
      </div>

      <div className="bg-gray-50 px-6 py-10 min-h-screen">
        <div className="max-w-4xl mx-auto w-full">
          {loading && (
            <div className="flex flex-col gap-6">
              <div className="bg-white p-6 animate-pulse">
                <div className="h-4 bg-gray-200 rounded w-48 mb-4" />
                <div className="h-4 bg-gray-100 rounded w-32 mb-2" />
                <div className="h-4 bg-gray-100 rounded w-40" />
              </div>
              <div className="bg-white p-6 animate-pulse">
                <div className="h-4 bg-gray-200 rounded w-full mb-3" />
                <div className="h-4 bg-gray-100 rounded w-full mb-3" />
                <div className="h-4 bg-gray-100 rounded w-2/3" />
              </div>
            </div>
          )}

          {!loading && error && (
            <div className="bg-white p-10 text-center">
              <p className="font-body text-brand-black/60 mb-4">{error}</p>
              <Link
                href="/account/orders"
                className="inline-block bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-xs px-6 py-3 hover:bg-brand-red-dark transition-colors"
              >
                Back to Orders
              </Link>
            </div>
          )}

          {!loading && !error && order && (
            <div className="flex flex-col gap-6">
              {/* Order Summary */}
              <div className="bg-white p-6">
                <div className="flex flex-wrap justify-between items-start gap-4 mb-6">
                  <div>
                    <p className="font-subheading text-xs uppercase tracking-widest text-brand-black/40 mb-1">
                      Order Status
                    </p>
                    <span
                      className={`inline-block font-subheading text-xs font-semibold uppercase tracking-widest px-3 py-1 ${statusBadge(order.status).className}`}
                    >
                      {statusBadge(order.status).label}
                    </span>
                  </div>
                  <div className="text-right">
                    <p className="font-subheading text-xs uppercase tracking-widest text-brand-black/40 mb-1">
                      Order Date
                    </p>
                    <p className="font-body text-sm text-brand-black">
                      {formatDate(order.created_at)}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div>
                    <p className="font-subheading text-xs uppercase tracking-widest text-brand-black/40 mb-1">
                      Customer
                    </p>
                    <p className="font-body text-sm text-brand-black">{order.customer_name}</p>
                    <p className="font-body text-sm text-brand-black/60">{order.customer_email}</p>
                    {order.customer_phone && (
                      <p className="font-body text-sm text-brand-black/60">{order.customer_phone}</p>
                    )}
                  </div>
                  <div>
                    <p className="font-subheading text-xs uppercase tracking-widest text-brand-black/40 mb-1">
                      Speed Tier
                    </p>
                    <p className="font-body text-sm text-brand-black">
                      {formatSpeedTier(order.speed_tier)}
                    </p>
                    {order.expected_delivery_date && (
                      <>
                        <p className="font-subheading text-xs uppercase tracking-widest text-brand-black/40 mb-1 mt-4">
                          Expected Delivery
                        </p>
                        <p className="font-body text-sm text-brand-black">
                          {formatDate(order.expected_delivery_date)}
                        </p>
                      </>
                    )}
                  </div>
                </div>

                {order.shipping_address && (
                  <div className="mt-6">
                    <p className="font-subheading text-xs uppercase tracking-widest text-brand-black/40 mb-1">
                      Shipping Address
                    </p>
                    <p className="font-body text-sm text-brand-black">
                      {order.shipping_address.line1}
                      {order.shipping_address.line2 && (
                        <>, {order.shipping_address.line2}</>
                      )}
                    </p>
                    <p className="font-body text-sm text-brand-black">
                      {order.shipping_address.city}, {order.shipping_address.province}{" "}
                      {order.shipping_address.postal_code}
                    </p>
                    <p className="font-body text-sm text-brand-black">
                      {order.shipping_address.country}
                    </p>
                  </div>
                )}
              </div>

              {/* Line Items */}
              <div className="bg-white p-6">
                <h2 className="font-display text-xl tracking-widest mb-4">Items</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-200">
                        <th className="text-left font-subheading text-xs uppercase tracking-widest text-brand-black/40 pb-3 pr-4">
                          Product
                        </th>
                        <th className="text-left font-subheading text-xs uppercase tracking-widest text-brand-black/40 pb-3 pr-4">
                          Method
                        </th>
                        <th className="text-left font-subheading text-xs uppercase tracking-widest text-brand-black/40 pb-3 pr-4">
                          Locations
                        </th>
                        <th className="text-left font-subheading text-xs uppercase tracking-widest text-brand-black/40 pb-3 pr-4">
                          Detail
                        </th>
                        <th className="text-right font-subheading text-xs uppercase tracking-widest text-brand-black/40 pb-3">
                          Total
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {order.order_items.map((item) => (
                        <tr key={item.id}>
                          <td className="py-4 pr-4 align-top">
                            <div className="flex items-start gap-3">
                              {item.canvas_render_url && (
                                <div className="flex-shrink-0">
                                  <Image
                                    src={item.canvas_render_url}
                                    alt={item.product_name}
                                    width={48}
                                    height={48}
                                    className="w-12 h-12 object-cover border border-gray-100"
                                  />
                                </div>
                              )}
                              {!item.canvas_render_url && item.design_file_url && (
                                <div className="flex-shrink-0">
                                  <Image
                                    src={item.design_file_url}
                                    alt={item.product_name}
                                    width={48}
                                    height={48}
                                    className="w-12 h-12 object-cover border border-gray-100"
                                  />
                                </div>
                              )}
                              <div>
                                <p className="font-body font-semibold text-brand-black">
                                  {item.product_name}
                                </p>
                                {item.color && (
                                  <p className="font-body text-xs text-brand-black/50">
                                    {item.color}
                                    {item.size ? ` / ${item.size}` : ""}
                                  </p>
                                )}
                                <p className="font-body text-xs text-brand-black/50">
                                  Qty: {item.quantity}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-4 pr-4 align-top font-body text-brand-black/70">
                            {formatMethod(item.print_method)}
                          </td>
                          <td className="py-4 pr-4 align-top font-body text-brand-black/70">
                            {item.locations && item.locations.length > 0
                              ? formatLocations(item.locations)
                              : "-"}
                          </td>
                          <td className="py-4 pr-4 align-top font-body text-brand-black/70">
                            {item.specs?.color_count != null && (
                              <span>{item.specs.color_count} color{item.specs.color_count !== 1 ? "s" : ""}</span>
                            )}
                            {item.specs?.stitch_count != null && (
                              <span>{item.specs.stitch_count.toLocaleString()} stitches</span>
                            )}
                            {item.specs?.color_count == null && item.specs?.stitch_count == null && (
                              <span>-</span>
                            )}
                          </td>
                          <td className="py-4 align-top text-right font-body font-semibold text-brand-black">
                            {formatCad(item.line_total)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Order Totals */}
              <div className="bg-white p-6">
                <h2 className="font-display text-xl tracking-widest mb-4">Summary</h2>
                <div className="flex flex-col gap-2 max-w-xs ml-auto">
                  <div className="flex justify-between">
                    <span className="font-subheading text-xs uppercase tracking-widest text-brand-black/40">
                      Subtotal
                    </span>
                    <span className="font-body text-sm text-brand-black">
                      {formatCad(order.subtotal_cad)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-subheading text-xs uppercase tracking-widest text-brand-black/40">
                      Setup Fees
                    </span>
                    <span className="font-body text-sm text-brand-black">
                      {formatCad(order.setup_fees_cad)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-subheading text-xs uppercase tracking-widest text-brand-black/40">
                      Shipping
                    </span>
                    <span className="font-body text-sm text-brand-black">
                      {formatCad(order.shipping_cad)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-gray-200 pt-3 mt-1">
                    <span className="font-subheading text-sm uppercase tracking-widest font-semibold text-brand-black">
                      Total
                    </span>
                    <span className="font-body text-sm font-semibold text-brand-black">
                      {formatCad(order.total_cad)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </StorefrontLayout>
  );
}
