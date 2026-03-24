"use client";

import { useState } from "react";
import type { Canvas as FabricCanvas } from "fabric";
import { Type, Shapes, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

// ─── Clipart SVG paths ────────────────────────────────────────────────────
const CLIPART = [
  { id: "star", label: "Star", path: "M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" },
  { id: "heart", label: "Heart", path: "M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" },
  { id: "crown", label: "Crown", path: "M2 19h20v2H2v-2zM2 6l5 5 5-8 5 8 5-5v11H2V6z" },
  { id: "lightning", label: "Lightning", path: "M13 2L4.09 12.26A1 1 0 0 0 5 14h5v8l8.91-10.26A1 1 0 0 0 18 10h-5V2z" },
  { id: "shield", label: "Shield", path: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" },
  { id: "diamond", label: "Diamond", path: "M12 2l9 7-9 13L3 9z" },
  { id: "burst", label: "Burst", path: "M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm0 3l1.8 3.6L18 9.2l-2.8 2.7.7 3.8-3.9-2-3.9 2 .7-3.8L6 9.2l4.2-.6z" },
  { id: "ribbon", label: "Ribbon", path: "M12 15l-6 4 1.5-7L2 8l7-1L12 1l3 6 7 1-5.5 4L18 19z" },
  { id: "infinity", label: "∞", path: "M12 12c-2-2.5-4-4-6-4a4 4 0 0 0 0 8c2 0 4-1.5 6-4zm0 0c2 2.5 4 4 6 4a4 4 0 0 0 0-8c-2 0-4 1.5-6 4z" },
  { id: "flame", label: "Flame", path: "M8.5 2c0 0 2 4 0 7 0 0 3-2 3-5 0 0 2 3 1 6 0 0 2-1 2-3 2 2 2 5 0 7-2 3-6 4-8 2-3-2-3-7 0-9 0 0 0 3 2 3-1-2 0-6 0-8z" },
  { id: "arrow", label: "Arrow", path: "M5 12h14M12 5l7 7-7 7" },
  { id: "paw", label: "Paw", path: "M11 4a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM17 4a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM8 9a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM20 9a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM12 22c-3.5 0-7-2-7-6 0-2 1.5-4 3.5-5.5S12 9 12 9s2 .5 3.5 1.5S19 14 19 16c0 4-3.5 6-7 6z" },
  { id: "circle", label: "Circle", path: "M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z" },
  { id: "triangle", label: "Triangle", path: "M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" },
  { id: "hexagon", label: "Hex", path: "M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" },
  { id: "baseball", label: "Ball", path: "M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10zM7 9c1 0 2.5.5 3 1.5M17 9c-1 0-2.5.5-3 1.5M9 15c.5 1 2 1.5 3 1.5s2.5-.5 3-1.5" },
  { id: "leaf", label: "Leaf", path: "M17 8C8 10 5.9 16.17 3.82 22H5.71c.57-1.35 1.27-2.65 2.15-3.67C9.5 16.45 12 14 17 8z" },
  { id: "sun", label: "Sun", path: "M12 17A5 5 0 1 0 12 7a5 5 0 0 0 0 10zM12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" },
  { id: "music", label: "Music", path: "M9 18V5l12-2v13M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 19a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" },
  { id: "anchor", label: "Anchor", path: "M12 22V12M8 12H5a7 7 0 0 0 14 0h-3M12 5a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 5v2" },
  { id: "cross", label: "Cross", path: "M11 2v20M2 11h20" },
  { id: "wings", label: "Wings", path: "M2 12c0-4 4-8 9-8 1 0 2 .2 2.8.5C12 6 10 8 10 10s1.5 4 4 4c1.5 0 3-.5 4-1.5C17.5 15.5 15 18 12 18c-5.5 0-10-2.7-10-6z" },
  { id: "compass", label: "Compass", path: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM16.24 7.76l-2.12 6.36-6.36 2.12 2.12-6.36 6.36-2.12z" },
  { id: "trophy", label: "Trophy", path: "M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M11 4h2v7l-2 2-2-2V4zM9 11v2a3 3 0 0 0 6 0v-2" },
  { id: "feather", label: "Feather", path: "M20.24 12.24a6 6 0 0 0-8.49-8.49L5 10.5V19h8.5zM16 8L2 22M17.5 15H9" },
];

const FONTS = [
  "Arial",
  "Arial Black",
  "Georgia",
  "Impact",
  "Times New Roman",
  "Courier New",
  "Verdana",
  "Trebuchet MS",
  "Comic Sans MS",
  "Palatino",
];

interface DesignToolsProps {
  fabricRef: React.RefObject<FabricCanvas | null>;
  onContentAdded: () => void;
}

export function DesignTools({ fabricRef, onContentAdded }: DesignToolsProps) {
  const [selectedFont, setSelectedFont] = useState("Arial Black");
  const [fontOpen, setFontOpen] = useState(false);

  const addText = async () => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const { IText } = await import("fabric");
    const text = new IText("Your Text Here", {
      left: 100,
      top: 180,
      fontSize: 36,
      fontFamily: selectedFont,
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

    const svgStr = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="${svgPath}"/></svg>`;
    const { loadSVGFromString } = await import("fabric");
    const { objects } = await loadSVGFromString(svgStr);
    if (!objects[0]) {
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
      {/* Font selector */}
      <div className="relative">
        <p className="font-subheading text-xs font-semibold uppercase tracking-widests text-brand-black/40 mb-1.5">
          Font
        </p>
        <button
          onClick={() => setFontOpen(!fontOpen)}
          className="flex items-center justify-between w-full px-3 py-2 border border-brand-grey-dark font-body text-sm hover:border-brand-red transition-colors"
          style={{ fontFamily: selectedFont }}
        >
          <span>{selectedFont}</span>
          <ChevronDown className="w-3.5 h-3.5 flex-shrink-0" />
        </button>
        {fontOpen && (
          <div className="absolute z-20 top-full left-0 right-0 bg-white border border-brand-grey-dark shadow-lg max-h-48 overflow-y-auto">
            {FONTS.map((font) => (
              <button
                key={font}
                onClick={() => { setSelectedFont(font); setFontOpen(false); }}
                className={cn(
                  "block w-full text-left px-3 py-2 font-body text-sm hover:bg-brand-grey hover:text-brand-red transition-colors",
                  selectedFont === font && "bg-brand-grey text-brand-red"
                )}
                style={{ fontFamily: font }}
              >
                {font}
              </button>
            ))}
          </div>
        )}
      </div>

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
        <p className="flex items-center gap-1.5 font-subheading text-xs font-semibold uppercase tracking-widests text-brand-black/40 mb-2">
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
