"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { StorefrontLayout } from "@/components/layout/StorefrontLayout";
import type { Order, OrderItem, OrderStatus } from "@/types/database";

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

function OrderSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      {[1, 2, 3].map((i) => (
        <div key={i} className="bg-white p-6 animate-pulse">
          <div className="flex justify-between items-start mb-4">
            <div className="h-4 bg-gray-200 rounded w-32" />
            <div className="h-5 bg-gray-200 rounded w-20" />
          </div>
          <div className="h-3 bg-gray-100 rounded w-24 mb-2" />
          <div className="h-4 bg-gray-200 rounded w-16" />
        </div>
      ))}
    </div>
  );
}

export default function AccountOrdersPage() {
  const [orders, setOrders] = useState<OrderWithItems[]>([]);
  const [loading, setLoading] = useState(true);
  const [unauthorized, setUnauthorized] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchOrders() {
      try {
        const res = await fetch("/api/account/orders");
        if (res.status === 401) {
          setUnauthorized(true);
          return;
        }
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          setError(body.error ?? "Failed to load orders.");
          return;
        }
        const data = await res.json();
        setOrders(data.orders ?? []);
      } catch {
        setError("Failed to load orders. Please try again.");
      } finally {
        setLoading(false);
      }
    }

    fetchOrders();
  }, []);

  return (
    <StorefrontLayout>
      <div className="bg-brand-black min-h-[200px] flex items-end px-6 py-10">
        <div className="max-w-4xl mx-auto w-full">
          <p className="label-red font-subheading text-xs uppercase tracking-widest mb-2">
            Customer Portal
          </p>
          <h1 className="font-display text-4xl text-white tracking-widest">
            Your Orders
          </h1>
        </div>
      </div>

      <div className="bg-gray-50 px-6 py-10 min-h-screen">
        <div className="max-w-4xl mx-auto w-full">
          <div className="flex justify-between items-center mb-8">
            <div />
            <Link
              href="/catalog"
              className="inline-block bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-xs px-6 py-3 hover:bg-brand-red-dark transition-colors"
            >
              Start a New Order
            </Link>
          </div>

          {loading && <OrderSkeleton />}

          {!loading && unauthorized && (
            <div className="bg-white p-10 text-center">
              <p className="font-body text-brand-black/60 mb-4">
                Sign in to view your orders.
              </p>
              <Link
                href="/account/login"
                className="inline-block bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-xs px-6 py-3 hover:bg-brand-red-dark transition-colors"
              >
                Sign In
              </Link>
            </div>
          )}

          {!loading && error && (
            <div className="bg-white p-10 text-center">
              <p className="font-body text-brand-black/60">{error}</p>
            </div>
          )}

          {!loading && !unauthorized && !error && orders.length === 0 && (
            <div className="bg-white p-10 text-center">
              <p className="font-display text-2xl tracking-widest mb-2">No orders yet.</p>
              <p className="font-body text-brand-black/50 mb-6">
                Start your first order and it will appear here.
              </p>
              <Link
                href="/catalog"
                className="inline-block bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-xs px-6 py-3 hover:bg-brand-red-dark transition-colors"
              >
                Browse Catalog
              </Link>
            </div>
          )}

          {!loading && !unauthorized && !error && orders.length > 0 && (
            <div className="flex flex-col gap-4">
              {orders.map((order) => {
                const badge = statusBadge(order.status);
                const shortId = order.id.slice(-8).toUpperCase();
                const itemCount = order.order_items?.length ?? 0;

                return (
                  <Link
                    key={order.id}
                    href={`/account/orders/${order.id}`}
                    className="block bg-white p-6 hover:shadow-md transition-shadow group"
                  >
                    <div className="flex justify-between items-start gap-4">
                      <div>
                        <p className="font-subheading text-xs uppercase tracking-widest text-brand-black/40 mb-1">
                          Order
                        </p>
                        <p className="font-display text-lg tracking-wider text-brand-black group-hover:text-brand-red transition-colors">
                          #{shortId}
                        </p>
                      </div>
                      <span
                        className={`inline-block font-subheading text-xs font-semibold uppercase tracking-widest px-3 py-1 ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-6 items-end">
                      <div>
                        <p className="font-subheading text-xs uppercase tracking-widest text-brand-black/40 mb-0.5">
                          Date
                        </p>
                        <p className="font-body text-sm text-brand-black">
                          {formatDate(order.created_at)}
                        </p>
                      </div>
                      <div>
                        <p className="font-subheading text-xs uppercase tracking-widest text-brand-black/40 mb-0.5">
                          Items
                        </p>
                        <p className="font-body text-sm text-brand-black">
                          {itemCount} {itemCount === 1 ? "item" : "items"}
                        </p>
                      </div>
                      <div>
                        <p className="font-subheading text-xs uppercase tracking-widest text-brand-black/40 mb-0.5">
                          Total
                        </p>
                        <p className="font-body text-sm font-semibold text-brand-black">
                          {formatCad(order.total_cad)}
                        </p>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </StorefrontLayout>
  );
}
