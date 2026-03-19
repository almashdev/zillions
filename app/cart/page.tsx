"use client";

import Link from "next/link";
import Image from "next/image";
import { useCartStore } from "@/lib/cart/cartStore";
import { StorefrontLayout } from "@/components/layout/StorefrontLayout";
import { formatCADFromDollars } from "@/lib/utils";
import { getShippingStatus } from "@/lib/pricing/engine";
import { Trash2, ArrowRight, Truck } from "lucide-react";

export default function CartPage() {
  const { items, removeItem, updateQuantity, subtotal } = useCartStore();
  const sub = subtotal();
  const shippingStatus = getShippingStatus(sub);
  const shipping = shippingStatus.isFreeShipping ? 0 : 25;
  const total = sub + shipping;

  return (
    // @ts-expect-error StorefrontLayout is async server component
    <StorefrontLayout>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="mb-8">
          <p className="label-red mb-2">Your Order</p>
          <h1 className="font-display text-5xl tracking-widest">Cart</h1>
        </div>

        {items.length === 0 ? (
          <div className="text-center py-20">
            <p className="font-subheading text-xl uppercase tracking-wide text-brand-black/40 mb-6">
              Your cart is empty
            </p>
            <Link
              href="/catalog"
              className="inline-flex items-center gap-2 px-8 py-4 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors"
            >
              Browse Products <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
            {/* Items */}
            <div className="lg:col-span-2 flex flex-col gap-4">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="flex gap-4 border border-brand-grey-dark p-4"
                >
                  {/* Mockup */}
                  <div className="w-24 h-24 bg-brand-grey flex-shrink-0 flex items-center justify-center">
                    {item.canvasRenderUrl ? (
                      <Image
                        src={item.canvasRenderUrl}
                        alt={item.productName}
                        width={96}
                        height={96}
                        className="object-cover"
                      />
                    ) : (
                      <span className="font-display text-3xl text-brand-grey-dark">
                        {item.productType === "t-shirt" && "👕"}
                        {item.productType === "hoodie" && "🧥"}
                        {item.productType.startsWith("hat") && "🧢"}
                        {!["t-shirt", "hoodie"].includes(item.productType) && !item.productType.startsWith("hat") && "📦"}
                      </span>
                    )}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <h3 className="font-subheading text-sm font-semibold uppercase tracking-wide">
                      {item.productName}
                    </h3>
                    <p className="font-body text-xs text-brand-black/50 mt-0.5">
                      {item.color} / {item.size} •{" "}
                      {item.printMethod.replace("_", " ").toUpperCase()} •{" "}
                      {item.locations.map((l) => l.replace("_", " ")).join(", ")}
                      {item.specs.color_count && ` • ${item.specs.color_count} colors`}
                      {item.specs.stitch_count && ` • ${(item.specs.stitch_count / 1000).toFixed(0)}k stitches`}
                    </p>

                    {/* Qty controls */}
                    <div className="flex items-center gap-3 mt-3">
                      <div className="flex items-center border border-brand-grey-dark">
                        <button
                          onClick={() => updateQuantity(item.id, Math.max(1, item.quantity - 1))}
                          className="w-8 h-8 font-subheading font-semibold text-sm hover:bg-brand-grey transition-colors"
                        >
                          −
                        </button>
                        <span className="w-10 h-8 flex items-center justify-center font-body text-sm">
                          {item.quantity}
                        </span>
                        <button
                          onClick={() => updateQuantity(item.id, item.quantity + 1)}
                          className="w-8 h-8 font-subheading font-semibold text-sm hover:bg-brand-grey transition-colors"
                        >
                          +
                        </button>
                      </div>
                      <button
                        onClick={() => removeItem(item.id)}
                        className="p-1.5 text-brand-black/30 hover:text-brand-red transition-colors"
                        aria-label="Remove item"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Price */}
                  <div className="text-right flex-shrink-0">
                    <p className="font-subheading text-sm font-semibold">
                      {formatCADFromDollars(item.lineTotal)}
                    </p>
                    {item.setupFees > 0 && (
                      <p className="font-body text-xs text-brand-black/40 mt-0.5">
                        incl. {formatCADFromDollars(item.setupFees)} setup
                      </p>
                    )}
                    <p className="font-body text-xs text-brand-black/40 mt-0.5">
                      {formatCADFromDollars(item.unitPrice)}/pc
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Order summary */}
            <div className="lg:col-span-1">
              <div className="border border-brand-grey-dark p-6 bg-brand-grey sticky top-24">
                <h2 className="font-subheading text-sm font-semibold uppercase tracking-widest mb-4">
                  Order Summary
                </h2>

                <div className="space-y-2.5 text-sm font-body">
                  <div className="flex justify-between">
                    <span className="text-brand-black/60">Subtotal</span>
                    <span className="font-semibold">{formatCADFromDollars(sub)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-brand-black/60">Shipping</span>
                    <span className={shippingStatus.isFreeShipping ? "text-green-700 font-semibold" : "font-semibold"}>
                      {shippingStatus.isFreeShipping ? "Free" : formatCADFromDollars(shipping)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-3 border-t border-brand-grey-dark">
                    <span className="font-subheading font-semibold uppercase tracking-wide text-xs">
                      Total
                    </span>
                    <span className="font-subheading font-semibold text-lg">
                      {formatCADFromDollars(total)}
                    </span>
                  </div>
                </div>

                {/* Free shipping bar */}
                {!shippingStatus.isFreeShipping && (
                  <div className="mt-4">
                    <div className="flex items-center gap-1.5 font-body text-xs text-brand-black/50 mb-1.5">
                      <Truck className="w-3.5 h-3.5" />
                      {formatCADFromDollars(shippingStatus.amountUntilFree)} more for free shipping
                    </div>
                    <div className="h-1.5 bg-white rounded-full overflow-hidden">
                      <div
                        className="h-full bg-brand-red rounded-full transition-all"
                        style={{ width: `${shippingStatus.progressPct}%` }}
                      />
                    </div>
                  </div>
                )}

                <Link
                  href="/checkout"
                  className="mt-6 flex items-center justify-center gap-2 w-full py-4 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors"
                >
                  Proceed to Checkout <ArrowRight className="w-4 h-4" />
                </Link>

                <Link
                  href="/catalog"
                  className="mt-3 flex items-center justify-center font-body text-sm text-brand-black/40 hover:text-brand-red transition-colors"
                >
                  Continue Shopping
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>
    </StorefrontLayout>
  );
}
