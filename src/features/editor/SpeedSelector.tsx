"use client";

import type { SpeedTier } from "@/types/database";
import { getExpectedDeliveryRange } from "@/lib/pricing/engine";
import { cn } from "@/lib/utils";

const SPEEDS: { value: SpeedTier; label: string; modifier: string; color: string }[] = [
  { value: "economy", label: "Economy", modifier: "−5%", color: "text-blue-600" },
  { value: "standard", label: "Standard", modifier: "Base price", color: "text-brand-black/60" },
  { value: "rush", label: "Rush", modifier: "+20%", color: "text-orange-700" },
];

interface SpeedSelectorProps {
  value: SpeedTier;
  onChange: (tier: SpeedTier) => void;
}

export function SpeedSelector({ value, onChange }: SpeedSelectorProps) {
  return (
    <div>
      <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/60 mb-2">
        Production Speed
      </p>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,5.5rem),1fr))] gap-2">
        {SPEEDS.map((s) => {
          const [min, max] = getExpectedDeliveryRange(s.value);
          return (
            <button
              key={s.value}
              onClick={() => onChange(s.value)}
              className={cn(
                "flex flex-col items-start p-3 border transition-colors",
                value === s.value
                  ? "border-brand-black bg-brand-black text-white"
                  : "border-brand-grey-dark hover:border-brand-red"
              )}
            >
              <span className="font-subheading text-sm font-semibold uppercase tracking-wide">
                {s.label}
              </span>
              <span
                className={cn(
                  "font-body text-xs mt-0.5",
                  value === s.value ? "text-white/60" : s.color
                )}
              >
                {s.modifier}
              </span>
              <span
                className={cn(
                  "font-body text-xs mt-1",
                  value === s.value ? "text-white/60" : "text-brand-black/60"
                )}
              >
                {min} to {max} days
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
