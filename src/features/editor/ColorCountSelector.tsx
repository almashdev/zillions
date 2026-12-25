"use client";

import { useCurrency } from "@/lib/currency/context";
import { SCREEN_PRINT_SETUP_PER_COLOR } from "@/lib/pricing/matrices";
import { cn } from "@/lib/utils";

interface ColorCountSelectorProps {
  value: number;
  onChange: (count: number) => void;
}

export function ColorCountSelector({ value, onChange }: ColorCountSelectorProps) {
  const { formatPrice } = useCurrency();
  return (
    <div>
      <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/60 mb-2">
        Ink colours: <span className="text-brand-black">{value}</span>
      </p>
      <div className="flex flex-wrap gap-1.5">
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <button
            key={n}
            onClick={() => onChange(n)}
            className={cn(
              "w-9 h-9 font-subheading text-sm font-semibold border transition-colors",
              value === n
                ? "bg-brand-black text-white border-brand-black"
                : "border-brand-grey-dark hover:border-brand-red hover:text-brand-red"
            )}
          >
            {n}
          </button>
        ))}
      </div>
      <p className="mt-1.5 font-body text-xs text-brand-black/60">
        More colours = higher price. Setup fee: {formatPrice(SCREEN_PRINT_SETUP_PER_COLOR)}/colour/location.
      </p>
    </div>
  );
}
