"use client";

import type { PrintSize } from "@/lib/pricing/types";
import type { ProductPrintArea } from "@/types/database";
import { cn } from "@/lib/utils";

const ALL_SIZES: { value: PrintSize; label: string; desc: string; maxW: number; maxH: number }[] = [
  { value: "small",  label: "Small",  desc: 'up to 4"×4"',   maxW: 4,  maxH: 4  },
  { value: "medium", label: "Medium", desc: 'up to 9"×9"',   maxW: 9,  maxH: 9  },
  { value: "large",  label: "Large",  desc: 'up to 14"×16"', maxW: 14, maxH: 16 },
  { value: "custom", label: "Custom", desc: "contact us",    maxW: 0,  maxH: 0  },
];

function getAvailableSizes(printArea?: ProductPrintArea): typeof ALL_SIZES {
  if (!printArea) return ALL_SIZES;
  const { max_width_inches: w, max_height_inches: h } = printArea;
  return ALL_SIZES.filter((s) => {
    if (s.value === "custom") return true;
    return s.maxW <= w && s.maxH <= h;
  });
}

interface PrintSizeSelectorProps {
  value: PrintSize;
  onChange: (size: PrintSize) => void;
  printArea?: ProductPrintArea;
}

export function PrintSizeSelector({ value, onChange, printArea }: PrintSizeSelectorProps) {
  const sizes = getAvailableSizes(printArea);

  // If current value is no longer available, reset to largest available non-custom
  const available = sizes.map((s) => s.value);
  const effectiveValue = available.includes(value)
    ? value
    : (sizes.findLast((s) => s.value !== "custom")?.value ?? "custom");

  return (
    <div>
      <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-2">
        Print Size
      </p>
      <div className="grid grid-cols-4 gap-1.5">
        {sizes.map((s) => (
          <button
            key={s.value}
            onClick={() => onChange(s.value)}
            className={cn(
              "flex flex-col items-center p-2.5 border transition-colors",
              effectiveValue === s.value
                ? "bg-brand-black text-white border-brand-black"
                : "border-brand-grey-dark hover:border-brand-red"
            )}
          >
            <span className="font-subheading text-xs font-semibold uppercase tracking-wide">
              {s.label}
            </span>
            <span
              className={cn(
                "font-body text-xs mt-0.5",
                effectiveValue === s.value ? "text-white/50" : "text-brand-black/40"
              )}
            >
              {s.desc}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
