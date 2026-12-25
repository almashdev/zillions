"use client";

import type { PriceBreakdown } from "@/lib/pricing/types";
import { useCurrency } from "@/lib/currency/context";
import { Truck } from "lucide-react";

interface PriceBreakdownPanelProps {
  breakdown: PriceBreakdown;
  sizeExtra: number;
  quantity: number;
  shippingStatus: {
    isFreeShipping: boolean;
    amountUntilFree: number;
    progressPct: number;
  };
  minDays: number;
  maxDays: number;
}

/** The price per piece shown already holds the speed: say so, instead of a factor to multiply again. */
const speedNote = (m: number) => (m > 1 ? `incl. +${Math.round((m - 1) * 100)}% rush` : `incl. -${Math.round((1 - m) * 100)}% economy`);

export function PriceBreakdownPanel({
  breakdown,
  sizeExtra,
  quantity,
  shippingStatus,
  minDays,
  maxDays,
}: PriceBreakdownPanelProps) {
  const { formatPrice } = useCurrency();
  // a small rush order pays at least the rush minimum: the part the price per piece does not show
  const rushMinimum = breakdown.lineTotal - breakdown.unitPrice * quantity - breakdown.setupFees;
  return (
    <div className="border border-brand-grey-dark p-4 bg-brand-grey">
      {/* Line items */}
      <div className="space-y-2">
        <div className="flex justify-between font-body text-sm">
          <span className="text-brand-black/60">
            Garment ({quantity} × {formatPrice(breakdown.garmentUnitPrice)})
          </span>
          <span className="font-semibold">
            {formatPrice(breakdown.garmentUnitPrice * quantity)}
          </span>
        </div>

        <div className="flex justify-between font-body text-sm">
          <span className="text-brand-black/60">
            Decoration ({quantity} × {formatPrice(breakdown.decorationPricePerPiece)})
            {breakdown.speedMultiplier !== 1 && (
              <span className="ml-1 text-brand-black/60">
                {speedNote(breakdown.speedMultiplier)}
              </span>
            )}
          </span>
          <span className="font-semibold">
            {formatPrice(breakdown.decorationPricePerPiece * quantity)}
          </span>
        </div>

        {breakdown.setupFees > 0 && (
          <div className="flex justify-between font-body text-sm">
            <span className="text-brand-black/60">Setup fees</span>
            <span className="font-semibold">{formatPrice(breakdown.setupFees)}</span>
          </div>
        )}

        {sizeExtra > 0 && (
          <div className="flex justify-between font-body text-sm" data-testid="size-extra">
            <span className="text-brand-black/60">2XL and larger</span>
            <span className="font-semibold">{formatPrice(sizeExtra)}</span>
          </div>
        )}

        {rushMinimum >= 0.01 && (
          <div className="flex justify-between font-body text-sm" data-testid="rush-minimum">
            <span className="text-brand-black/60">Rush minimum</span>
            <span className="font-semibold">{formatPrice(rushMinimum)}</span>
          </div>
        )}

        <div className="flex justify-between font-body text-sm pt-2 border-t border-brand-grey-dark">
          <span className="font-semibold uppercase tracking-wide font-subheading text-xs">
            Subtotal
          </span>
          <span className="font-semibold text-base">
            {formatPrice(breakdown.lineTotal + sizeExtra)}
          </span>
        </div>

        <div className="flex justify-between font-body text-xs text-brand-black/60">
          <span>{formatPrice(breakdown.unitPrice)}/pc (incl. decoration)</span>
          <span>Est. delivery: {minDays} to {maxDays} business days</span>
        </div>
      </div>

      {/* Free shipping bar */}
      <div className="mt-4">
        <div className="flex items-center justify-between mb-1.5">
          <div className="flex items-center gap-1.5 font-body text-xs text-brand-black/60">
            <Truck className="w-3.5 h-3.5" />
            {shippingStatus.isFreeShipping ? (
              <span className="text-green-700 font-semibold">Free shipping unlocked!</span>
            ) : (
              <span>
                {formatPrice(shippingStatus.amountUntilFree)} more for free shipping
              </span>
            )}
          </div>
          <span className="font-body text-xs text-brand-black/60">$500 threshold</span>
        </div>
        <div className="h-1.5 bg-white rounded-full overflow-hidden">
          <div
            className="h-full bg-brand-red transition-all duration-300 rounded-full"
            style={{ width: `${shippingStatus.progressPct}%` }}
          />
        </div>
      </div>
    </div>
  );
}
