"use client";

import type { PriceBreakdown } from "@/lib/pricing/types";
import { formatCADFromDollars } from "@/lib/utils";
import { Truck } from "lucide-react";

interface PriceBreakdownPanelProps {
  breakdown: PriceBreakdown;
  quantity: number;
  shippingStatus: {
    isFreeShipping: boolean;
    amountUntilFree: number;
    progressPct: number;
  };
  minDays: number;
  maxDays: number;
}

export function PriceBreakdownPanel({
  breakdown,
  quantity,
  shippingStatus,
  minDays,
  maxDays,
}: PriceBreakdownPanelProps) {
  return (
    <div className="border border-brand-grey-dark p-4 bg-brand-grey">
      {/* Line items */}
      <div className="space-y-2">
        <div className="flex justify-between font-body text-sm">
          <span className="text-brand-black/60">
            Garment ({quantity} × {formatCADFromDollars(breakdown.garmentUnitPrice)})
          </span>
          <span className="font-semibold">
            {formatCADFromDollars(breakdown.garmentUnitPrice * quantity)}
          </span>
        </div>

        <div className="flex justify-between font-body text-sm">
          <span className="text-brand-black/60">
            Decoration ({quantity} × {formatCADFromDollars(breakdown.decorationPricePerPiece)})
            {breakdown.speedMultiplier !== 1 && (
              <span className="ml-1 text-brand-black/40">
                ×{breakdown.speedMultiplier}
              </span>
            )}
          </span>
          <span className="font-semibold">
            {formatCADFromDollars(breakdown.decorationPricePerPiece * quantity)}
          </span>
        </div>

        {breakdown.setupFees > 0 && (
          <div className="flex justify-between font-body text-sm">
            <span className="text-brand-black/60">Setup fees</span>
            <span className="font-semibold">{formatCADFromDollars(breakdown.setupFees)}</span>
          </div>
        )}

        <div className="flex justify-between font-body text-sm pt-2 border-t border-brand-grey-dark">
          <span className="font-semibold uppercase tracking-wide font-subheading text-xs">
            Subtotal
          </span>
          <span className="font-semibold text-base">
            {formatCADFromDollars(breakdown.lineTotal)}
          </span>
        </div>

        <div className="flex justify-between font-body text-xs text-brand-black/40">
          <span>{formatCADFromDollars(breakdown.unitPrice)}/pc (incl. decoration)</span>
          <span>Est. delivery: {minDays}–{maxDays} business days</span>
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
                {formatCADFromDollars(shippingStatus.amountUntilFree)} more for free shipping
              </span>
            )}
          </div>
          <span className="font-body text-xs text-brand-black/40">$500 threshold</span>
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
