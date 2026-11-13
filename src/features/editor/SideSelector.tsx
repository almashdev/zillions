"use client";

import type { ProductPrintArea, PrintLocation } from "@/types/database";
import { cn } from "@/lib/utils";

interface SideSelectorProps {
  printAreas: ProductPrintArea[];
  activeSide: PrintLocation;
  onSideChange: (side: PrintLocation) => void;
}

export function SideSelector({ printAreas, activeSide, onSideChange }: SideSelectorProps) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {printAreas.map((area) => (
        <button
          key={area.location}
          onClick={() => onSideChange(area.location)}
          className={cn(
            "px-3 py-1.5 font-subheading text-xs font-semibold uppercase tracking-wide border transition-colors",
            activeSide === area.location
              ? "bg-brand-black text-white border-brand-black"
              : "border-brand-grey-dark text-brand-black/60 hover:border-brand-red hover:text-brand-red"
          )}
        >
          {area.label}
        </button>
      ))}
    </div>
  );
}
