"use client";

import type { PrintSize } from "@/lib/pricing/types";
import { cn } from "@/lib/utils";

const SIZES: { value: PrintSize; label: string; desc: string }[] = [
  { value: "small", label: "Small", desc: 'up to 4"×4"' },
  { value: "medium", label: "Medium", desc: 'up to 9"×9"' },
  { value: "large", label: "Large", desc: 'up to 14"×16"' },
  { value: "custom", label: "Custom", desc: "contact us" },
];

interface PrintSizeSelectorProps {
  value: PrintSize;
  onChange: (size: PrintSize) => void;
}

export function PrintSizeSelector({ value, onChange }: PrintSizeSelectorProps) {
  return (
    <div>
      <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-2">
        Print Size
      </p>
      <div className="grid grid-cols-4 gap-1.5">
        {SIZES.map((s) => (
          <button
            key={s.value}
            onClick={() => onChange(s.value)}
            className={cn(
              "flex flex-col items-center p-2.5 border transition-colors",
              value === s.value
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
                value === s.value ? "text-white/50" : "text-brand-black/40"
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
