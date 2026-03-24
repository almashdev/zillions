"use client";

import type { QtyNudge } from "@/lib/pricing/types";
import { useCurrency } from "@/lib/currency/context";
import { TrendingDown } from "lucide-react";

interface QuantityInputProps {
  value: number;
  onChange: (qty: number) => void;
  nudge: QtyNudge;
}

export function QuantityInput({ value, onChange, nudge }: QuantityInputProps) {
  const { formatPrice } = useCurrency();
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const n = parseInt(e.target.value, 10);
    if (!isNaN(n) && n >= 1) onChange(n);
  };

  const adjust = (delta: number) => {
    const newVal = Math.max(1, value + delta);
    onChange(newVal);
  };

  return (
    <div>
      <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-2">
        Quantity
      </p>
      <div className="flex items-center gap-2">
        <button
          onClick={() => adjust(-1)}
          className="w-10 h-10 border border-brand-grey-dark font-subheading text-xl font-semibold hover:border-brand-red hover:text-brand-red transition-colors flex items-center justify-center"
          aria-label="Decrease quantity"
        >
          −
        </button>
        <input
          type="number"
          min={1}
          value={value}
          onChange={handleChange}
          className="w-20 h-10 text-center border border-brand-grey-dark font-subheading text-sm font-semibold focus:outline-none focus:border-brand-black"
        />
        <button
          onClick={() => adjust(1)}
          className="w-10 h-10 border border-brand-grey-dark font-subheading text-xl font-semibold hover:border-brand-red hover:text-brand-red transition-colors flex items-center justify-center"
          aria-label="Increase quantity"
        >
          +
        </button>
        {nudge.nextTierQty && (
          <button
            onClick={() => onChange(nudge.nextTierQty!)}
            className="ml-1 px-3 h-10 bg-brand-grey border border-brand-grey-dark font-subheading text-xs font-semibold uppercase tracking-wide hover:border-brand-red hover:text-brand-red transition-colors"
          >
            Jump to {nudge.nextTierQty}
          </button>
        )}
      </div>

      {/* Qty nudge */}
      {nudge.nextTierQty && nudge.savingsPerUnit > 0 && (
        <div className="mt-2 flex items-start gap-2 p-2.5 bg-brand-grey border border-brand-grey-dark">
          <TrendingDown className="w-4 h-4 text-green-600 flex-shrink-0 mt-0.5" />
          <p className="font-body text-xs text-brand-black/70 leading-relaxed">
            Add{" "}
            <span className="font-semibold text-brand-black">
              {nudge.nextTierQty - value} more
            </span>{" "}
            to reach{" "}
            <span className="font-semibold text-brand-black">{nudge.nextTierQty} units</span>{" "}
            and save{" "}
            <span className="font-semibold text-green-700">
              {formatPrice(nudge.savingsPerUnit)}/pc
            </span>{" "}
            (total savings:{" "}
            <span className="font-semibold text-green-700">
              {formatPrice(nudge.totalSavings)}
            </span>)
          </p>
        </div>
      )}
    </div>
  );
}
