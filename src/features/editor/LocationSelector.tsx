"use client";

import type { ProductPrintArea, PrintLocation } from "@/types/database";
import { cn } from "@/lib/utils";

interface LocationSelectorProps {
  printAreas: ProductPrintArea[];
  selected: PrintLocation[];
  onChange: (locations: PrintLocation[]) => void;
}

export function LocationSelector({ printAreas, selected, onChange }: LocationSelectorProps) {
  const toggle = (location: PrintLocation) => {
    if (selected.includes(location)) {
      // Keep at least one selected
      if (selected.length === 1) return;
      onChange(selected.filter((l) => l !== location));
    } else {
      onChange([...selected, location]);
    }
  };

  return (
    <div>
      <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/60 mb-2">
        Print Locations{" "}
        <span className="text-brand-black normal-case">(each adds cost)</span>
      </p>
      <div className="flex flex-wrap gap-2">
        {printAreas.map((area) => {
          const isSelected = selected.includes(area.location);
          return (
            <button data-bm="sm"
              key={area.location}
              onClick={() => toggle(area.location)}
              className={cn(
                "px-3 py-1.5 border font-subheading text-xs font-semibold uppercase tracking-wide transition-colors",
                isSelected
                  ? "bg-brand-red text-white border-brand-red"
                  : "border-brand-grey-dark text-brand-black/60 hover:border-brand-red hover:text-brand-red"
              )}
            >
              {area.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
