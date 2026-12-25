"use client";

import type { PrintMethod } from "@/types/database";
import { cn } from "@/lib/utils";

const METHOD_LABELS: Record<PrintMethod, { label: string; desc: string }> = {
  screen_print: { label: "Screen Print", desc: "Best for 24+ units" },
  embroidery: { label: "Embroidery", desc: "Thread stitched" },
  dtf: { label: "DTF", desc: "No minimums" },
  dtg: { label: "DTG", desc: "Photo quality" },
};

interface PrintMethodSelectorProps {
  availableMethods: PrintMethod[];
  selected: PrintMethod;
  onChange: (method: PrintMethod) => void;
}

export function PrintMethodSelector({ availableMethods, selected, onChange }: PrintMethodSelectorProps) {
  return (
    <div>
      <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/60 mb-2">
        Print Method
      </p>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,max(8.5rem,calc(50%-0.5rem))),1fr))] gap-2">
        {availableMethods.map((method) => {
          const { label, desc } = METHOD_LABELS[method];
          return (
            <button
              key={method}
              onClick={() => onChange(method)}
              className={cn(
                "flex flex-col items-start p-3 border transition-colors text-left",
                selected === method
                  ? "border-brand-black bg-brand-black text-white"
                  : "border-brand-grey-dark hover:border-brand-red"
              )}
            >
              <span className="font-subheading text-sm font-semibold uppercase tracking-wide">
                {label}
              </span>
              <span
                className={cn(
                  "font-body text-xs mt-0.5",
                  selected === method ? "text-white/60" : "text-brand-black/60"
                )}
              >
                {desc}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
