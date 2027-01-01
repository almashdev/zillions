"use client";

import Link from "next/link";
import { useCartItems, useCartReady, useCartStore } from "@/lib/cart/cartStore";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { LineTools } from "@/features/cart/LineTools";
import { DesignPictures } from "@/features/garment/DesignPictures";
import { ShareCart } from "@/features/cart/ShareCart";
import { useCartPrices } from "@/features/cart/use-cart-prices";
import { bySize } from "@/lib/sizes";
import { calculateShipping, getShippingStatus } from "@/lib/pricing/engine";
import { useCurrency } from "@/lib/currency/context";
import { METHOD } from "@/features/shop/labels";
import { Trash2, ArrowRight, Truck } from "lucide-react";

export default function CartPage() {
  const items = useCartItems(), ready = useCartReady(), removeItem = useCartStore((s) => s.removeItem);
  const { totals, offered, hexes, problem } = useCartPrices();
  const { formatPrice } = useCurrency();
  // the server's own subtotal and shipping once it answered; the browser's until then
  const sub = totals ? totals.subtotal_cents / 100 : items.reduce((n, i) => n + i.lineTotal, 0);
  const shippingStatus = getShippingStatus(sub);
  const shipping = totals ? totals.shipping_cents / 100 : calculateShipping(sub);
  const total = sub + shipping;

  return (
    <StorefrontLayout>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="mb-8">
          <p className="label-red mb-2">Your Order</p>
          <h1 className="font-display text-5xl tracking-widest">Cart</h1>
        </div>

        {!ready ? <p className="font-body py-20 text-center" role="status">Opening your cart</p> : items.length === 0 ? (
          <div className="text-center py-20">
            <p className="font-subheading text-xl uppercase tracking-wide text-brand-black/60 mb-6">
              Your cart is empty
            </p>
            <Link data-bm="primary"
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
                  className="flex flex-wrap gap-x-4 gap-y-3 border border-brand-grey-dark p-4"
                >
                  {/* Mockup */}
                  <DesignPictures name={item.productName} type={item.productType} colour={item.colorHex ?? hexes[item.id]} sides={item.sides} render={item.canvasRenderUrl} />

                  {/* Info */}
                  <div className="min-w-44 flex-1">
                    <h3 className="font-subheading text-sm font-semibold uppercase tracking-wide">
                      {item.productName}
                    </h3>
                    <p className="font-body text-xs text-brand-black/60 mt-0.5">
                      {item.color} •{" "}
                      {METHOD[item.printMethod] ?? item.printMethod} •{" "}
                      {item.locations.map((l) => l.replaceAll("_", " ")).join(", ")}
                      {item.printMethod === "screen_print" && item.specs.color_count && ` • ${item.specs.color_count} ${item.specs.color_count === 1 ? "colour" : "colours"}`}
                      {item.printMethod === "embroidery" && item.specs.stitch_count && ` • ${(item.specs.stitch_count / 1000).toFixed(0)}k stitches`}
                    </p>
                    {/* Size breakdown */}
                    {item.sizeBreakdown && Object.keys(item.sizeBreakdown).length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-1.5">
                        {Object.entries(item.sizeBreakdown)
                          .filter(([, qty]) => qty > 0)
                          .sort(([a], [b]) => bySize(a, b))
                          .map(([size, qty]) => (
                            <span key={size} className="px-2 py-0.5 bg-brand-grey border border-brand-grey-dark font-subheading text-xs font-semibold uppercase tracking-wide">
                              {size}: {qty}
                            </span>
                          ))}
                      </div>
                    )}

                    {/* Total qty + remove */}
                    <div className="flex items-center gap-3 mt-2">
                      <span className="font-subheading text-xs font-semibold uppercase tracking-wide text-brand-black/60">
                        {item.quantity} pcs total
                      </span>
                      <button
                        onClick={() => removeItem(item.id)}
                        className="h-11 w-11 grid place-items-center text-brand-black/60 hover:text-brand-red transition-colors"
                        aria-label={`Remove ${item.productName}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Price */}
                  <div className="basis-full text-right sm:basis-auto">
                    <p className="font-subheading text-sm font-semibold">
                      {formatPrice(item.lineTotal)}
                    </p>
                    {item.setupFees - (item.sizeExtra ?? 0) >= 0.01 && (
                      <p className="font-body text-xs text-brand-black/60 mt-0.5">
                        incl. {formatPrice(item.setupFees - (item.sizeExtra ?? 0))} setup
                      </p>
                    )}
                    {item.setupDone && (
                      <p className="font-body text-xs text-brand-black/60 mt-0.5" data-testid="setup-done">
                        Same design, so its setup is not charged again
                      </p>
                    )}
                    {!!item.sizeExtra && (
                      <p className="font-body text-xs text-brand-black/60 mt-0.5" data-testid="size-extra">
                        incl. {formatPrice(item.sizeExtra)} for 2XL and larger
                      </p>
                    )}
                    <p className="font-body text-xs text-brand-black/60 mt-0.5">
                      {formatPrice(item.unitPrice)}/pc
                    </p>
                  </div>
                  <div className="basis-full"><LineTools item={item} offered={offered[item.id] ?? []} /></div>
                </div>
              ))}
              <ShareCart />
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
                    <span className="font-semibold">{formatPrice(sub)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-brand-black/60">Shipping</span>
                    <span className={shippingStatus.isFreeShipping ? "text-green-700 font-semibold" : "font-semibold"}>
                      {shippingStatus.isFreeShipping ? "Free" : formatPrice(shipping)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-3 border-t border-brand-grey-dark">
                    <span className="font-subheading font-semibold uppercase tracking-wide text-xs">
                      Total before tax
                    </span>
                    <span className="font-subheading font-semibold text-lg">
                      {formatPrice(total)}
                    </span>
                  </div>
                </div>

                {problem && <p role="alert" className="mt-4 font-body text-sm text-brand-red">{problem}</p>}

                {/* Free shipping bar */}
                {!shippingStatus.isFreeShipping && (
                  <div className="mt-4">
                    <div className="flex items-center gap-1.5 font-body text-xs text-brand-black/60 mb-1.5">
                      <Truck className="w-3.5 h-3.5" />
                      {formatPrice(shippingStatus.amountUntilFree)} more for free shipping
                    </div>
                    <div className="h-1.5 bg-white rounded-full overflow-hidden">
                      <div
                        className="h-full bg-brand-red rounded-full transition-all"
                        style={{ width: `${shippingStatus.progressPct}%` }}
                      />
                    </div>
                  </div>
                )}

                <Link data-bm="primary"
                  href="/checkout"
                  className="mt-6 flex items-center justify-center gap-2 w-full py-4 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors"
                >
                  Proceed to Checkout <ArrowRight className="w-4 h-4" />
                </Link>

                <Link
                  href="/catalog"
                  className="mt-3 flex items-center justify-center font-body text-sm text-brand-black/60 hover:text-brand-red transition-colors"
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
