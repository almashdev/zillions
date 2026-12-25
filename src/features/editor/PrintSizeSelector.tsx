"use client";

import type { PrintSize } from "@/lib/pricing/types";
import type { ProductPrintArea } from "@/types/database";
import { effectiveSize, printSizesFor } from "@/lib/editor/print-size";
import { cn } from "@/lib/utils";

interface PrintSizeSelectorProps {
  value: PrintSize;
  onChange: (size: PrintSize) => void;
  printArea?: ProductPrintArea;
}

export function PrintSizeSelector({ value, onChange, printArea }: PrintSizeSelectorProps) {
  const sizes = printSizesFor(printArea), effectiveValue = effectiveSize(value, printArea);

  return (
    <div>
      <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/60 mb-2">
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
                effectiveValue === s.value ? "text-white/60" : "text-brand-black/60"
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
