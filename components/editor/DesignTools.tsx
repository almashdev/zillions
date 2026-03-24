"use client";

import type { Canvas as FabricCanvas } from "fabric";
import { Type, Shapes } from "lucide-react";
import { cn } from "@/lib/utils";

// ─── Clipart SVG paths ────────────────────────────────────────────────────
const CLIPART = [
  {
    id: "star",
    label: "Star",
    path: "M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z",
  },
  {
    id: "heart",
    label: "Heart",
    path: "M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z",
  },
  {
    id: "crown",
    label: "Crown",
    path: "M2 19h20v2H2v-2zM2 6l5 5 5-8 5 8 5-5v11H2V6z",
  },
  {
    id: "lightning",
    label: "Lightning",
    path: "M13 2L4.09 12.26A1 1 0 0 0 5 14h5v8l8.91-10.26A1 1 0 0 0 18 10h-5V2z",
  },
  {
    id: "shield",
    label: "Shield",
    path: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z",
  },
  {
    id: "diamond",
    label: "Diamond",
    path: "M12 2l9 7-9 13L3 9z",
  },
  {
    id: "circle-star",
    label: "Burst",
    path: "M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm0 3l1.8 3.6L18 9.2l-2.8 2.7.7 3.8-3.9-2-3.9 2 .7-3.8L6 9.2l4.2-.6z",
  },
  {
    id: "ribbon",
    label: "Ribbon",
    path: "M12 15l-6 4 1.5-7L2 8l7-1L12 1l3 6 7 1-5.5 4L18 19z",
  },
  {
    id: "infinity",
    label: "∞",
    path: "M12 12c-2-2.5-4-4-6-4a4 4 0 0 0 0 8c2 0 4-1.5 6-4zm0 0c2 2.5 4 4 6 4a4 4 0 0 0 0-8c-2 0-4 1.5-6 4z",
  },
  {
    id: "flame",
    label: "Flame",
    path: "M8.5 2c0 0 2 4 0 7 0 0 3-2 3-5 0 0 2 3 1 6 0 0 2-1 2-3 2 2 2 5 0 7-2 3-6 4-8 2-3-2-3-7 0-9 0 0 0 3 2 3-1-2 0-6 0-8z",
  },
  {
    id: "arrow",
    label: "Arrow",
    path: "M5 12h14M12 5l7 7-7 7",
  },
  {
    id: "pawprint",
    label: "Paw",
    path: "M11 4a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM17 4a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM8 9a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM20 9a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM12 22c-3.5 0-7-2-7-6 0-2 1.5-4 3.5-5.5S12 9 12 9s2 .5 3.5 1.5S19 14 19 16c0 4-3.5 6-7 6z",
  },
];

interface DesignToolsProps {
  fabricRef: React.RefObject<FabricCanvas | null>;
  onContentAdded: () => void;
}

export function DesignTools({ fabricRef, onContentAdded }: DesignToolsProps) {
  const addText = async () => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const { IText } = await import("fabric");
    const text = new IText("Your Text Here", {
      left: 100,
      top: 180,
      fontSize: 36,
      fontFamily: "Arial",
      fill: "#000000",
      fontWeight: "bold",
    });
    canvas.add(text);
    canvas.setActiveObject(text);
    text.enterEditing();
    text.selectAll();
    canvas.renderAll();
    onContentAdded();
  };

  const addClipart = async (svgPath: string) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const { Path } = await import("fabric");

    // Wrap path in minimal SVG and load via loadSVGFromString
    const svgStr = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="${svgPath}"/></svg>`;
    const { loadSVGFromString } = await import("fabric");
    const { objects } = await loadSVGFromString(svgStr);
    if (!objects[0]) {
      // Fallback: create a Path directly
      const path = new Path(svgPath, {
        left: 160,
        top: 160,
        fill: "#000000",
        scaleX: 8,
        scaleY: 8,
      });
      canvas.add(path);
      canvas.setActiveObject(path);
    } else {
      const obj = objects[0];
      obj.set({ left: 200, top: 200, scaleX: 8, scaleY: 8, fill: "#000000" });
      canvas.add(obj);
      canvas.setActiveObject(obj);
    }
    canvas.renderAll();
    onContentAdded();
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Add Text */}
      <button
        onClick={addText}
        className="flex items-center gap-2 w-full px-4 py-2.5 border border-brand-grey-dark font-subheading text-xs font-semibold uppercase tracking-wide hover:border-brand-red hover:text-brand-red transition-colors"
      >
        <Type className="w-4 h-4" />
        Add Text
      </button>

      {/* Clipart */}
      <div>
        <p className="flex items-center gap-1.5 font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-2">
          <Shapes className="w-3.5 h-3.5" />
          Clipart
        </p>
        <div className="grid grid-cols-6 gap-1.5">
          {CLIPART.map((clip) => (
            <button
              key={clip.id}
              title={clip.label}
              onClick={() => addClipart(clip.path)}
              className={cn(
                "flex items-center justify-center p-2 border border-brand-grey-dark hover:border-brand-red hover:bg-brand-grey transition-colors aspect-square"
              )}
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current text-brand-black">
                <path d={clip.path} />
              </svg>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
