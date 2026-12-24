"use client";

import { Check } from "lucide-react";
import type { ProductPrintArea, PrintLocation } from "@/types/database";
import { cn } from "@/lib/utils";

interface SideSelectorProps {
  printAreas: ProductPrintArea[];
  activeSide: PrintLocation;
  /** The sides that carry artwork: they get a tick. */
  printed: PrintLocation[];
  onSideChange: (side: PrintLocation) => void;
}

export function SideSelector({ printAreas, activeSide, printed, onSideChange }: SideSelectorProps) {
  return (
    <div role="group" aria-label="Side to design" className="flex flex-wrap gap-1.5">
      {printAreas.map((area) => (
        <button
          key={area.location}
          type="button"
          aria-pressed={activeSide === area.location}
          onClick={() => onSideChange(area.location)}
          className={cn(
            "inline-flex min-h-11 items-center gap-1.5 border px-3 font-subheading text-xs font-semibold uppercase tracking-wide transition-colors",
            activeSide === area.location
              ? "bg-brand-black text-white border-brand-black"
              : "border-brand-grey-dark text-brand-black/70 hover:border-brand-red hover:text-brand-red"
          )}
        >
          {area.label}
          {printed.includes(area.location) && <><Check className="h-3.5 w-3.5" aria-hidden /><span className="sr-only">has artwork</span></>}
        </button>
      ))}
    </div>
  );
}
