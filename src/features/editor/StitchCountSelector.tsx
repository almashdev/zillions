"use client";

import { useCurrency } from "@/lib/currency/context";
import { EMBROIDERY_DIGITIZING_BASE, EMBROIDERY_DIGITIZING_PER_1K_ABOVE_8K } from "@/lib/pricing/matrices";
import { cn } from "@/lib/utils";

const STITCH_OPTIONS = [5000, 6000, 7000, 8000, 9000, 10000, 12000, 15000, 18000, 20000];

interface StitchCountSelectorProps {
  value: number;
  onChange: (count: number) => void;
}

export function StitchCountSelector({ value, onChange }: StitchCountSelectorProps) {
  const { formatPrice } = useCurrency();
  return (
    <div>
      <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/60 mb-2">
        Stitch Count:{" "}
        <span className="text-brand-black">{value.toLocaleString("en-CA")} stitches</span>
      </p>
      <div className="grid grid-cols-5 gap-1.5">
        {STITCH_OPTIONS.map((s) => (
          <button
            key={s}
            onClick={() => onChange(s)}
            className={cn(
              "py-2 font-subheading text-xs font-semibold border transition-colors",
              value === s
                ? "bg-brand-black text-white border-brand-black"
                : "border-brand-grey-dark text-brand-black/60 hover:border-brand-red hover:text-brand-red"
            )}
          >
            {(s / 1000).toFixed(0)}k
          </button>
        ))}
      </div>
      <p className="mt-1.5 font-body text-xs text-brand-black/60">
        Digitizing fee: {formatPrice(EMBROIDERY_DIGITIZING_BASE)} (up to 8k stitches) + {formatPrice(EMBROIDERY_DIGITIZING_PER_1K_ABOVE_8K)}/1k above.
      </p>
    </div>
  );
}
