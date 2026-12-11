"use client";

import { useState, useEffect, useCallback } from "react";
import type { Canvas as FabricCanvas } from "fabric";
import { Type, Shapes, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { CLIPART, FONTS } from "@/lib/editor/assets";

// ─── Google Fonts to load ────────────────────────────────────────────────────
const GOOGLE_FONT_FAMILIES = [
  "Bebas+Neue:wght@400",
  "Oswald:wght@400;700",
  "Montserrat:wght@400;700",
  "Playfair+Display:wght@400;700",
  "Lobster:wght@400",
  "Pacifico:wght@400",
  "Anton:wght@400",
  "Russo+One:wght@400",
  "Bangers:wght@400",
  "Permanent+Marker:wght@400",
  "Special+Elite:wght@400",
  "Raleway:wght@400;700",
  "Righteous:wght@400",
  "Boogaloo:wght@400",
  "Press+Start+2P:wght@400",
];

// ─── Clipart SVG paths ────────────────────────────────────────────────────
interface DesignToolsProps {
  fabricRef: React.RefObject<FabricCanvas | null>;
  onContentAdded: () => void;
}

export function DesignTools({ fabricRef, onContentAdded }: DesignToolsProps) {
  const [selectedFont, setSelectedFont] = useState("Impact");
  const [fontOpen, setFontOpen] = useState(false);
  const [textColor, setTextColor] = useState("#000000");
  const [clipartColor, setClipartColor] = useState("#000000");

  // Load Google Fonts
  useEffect(() => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = `https://fonts.googleapis.com/css2?${GOOGLE_FONT_FAMILIES.map((f) => `family=${f}`).join("&")}&display=swap`;
    document.head.appendChild(link);
    return () => {
      if (document.head.contains(link)) document.head.removeChild(link);
    };
  }, []);

  const applyColorToSelected = useCallback((color: string, types: string[]) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const active = canvas.getActiveObject();
    if (active && types.includes(active.type ?? "")) {
      active.set({ fill: color });
      canvas.renderAll();
    }
  }, [fabricRef]);

  const handleTextColorChange = useCallback((color: string) => {
    setTextColor(color);
    applyColorToSelected(color, ["i-text", "text", "textbox"]);
  }, [applyColorToSelected]);

  const handleClipartColorChange = useCallback((color: string) => {
    setClipartColor(color);
    applyColorToSelected(color, ["path", "group"]);
  }, [applyColorToSelected]);

  const addText = async () => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const { IText } = await import("fabric");
    const text = new IText("Your Text Here", {
      left: 100,
      top: 180,
      fontSize: 36,
      fontFamily: selectedFont,
      fill: textColor,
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

    const svgStr = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="${svgPath}" fill="${clipartColor}"/></svg>`;
    const { loadSVGFromString } = await import("fabric");
    const { objects } = await loadSVGFromString(svgStr);
    if (!objects[0]) {
      const path = new Path(svgPath, {
        left: 160,
        top: 160,
        fill: clipartColor,
        scaleX: 8,
        scaleY: 8,
      });
      canvas.add(path);
      canvas.setActiveObject(path);
    } else {
      const obj = objects[0];
      obj.set({ left: 200, top: 200, scaleX: 8, scaleY: 8, fill: clipartColor });
      canvas.add(obj);
      canvas.setActiveObject(obj);
    }
    canvas.renderAll();
    onContentAdded();
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Text tools */}
      <div className="flex flex-col gap-2">
        <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/60">
          Text
        </p>

        {/* Font selector */}
        <div className="relative">
          <button
            onClick={() => setFontOpen(!fontOpen)}
            className="flex items-center justify-between w-full px-3 py-2 border border-brand-grey-dark font-body text-sm hover:border-brand-red transition-colors"
            style={{ fontFamily: selectedFont }}
          >
            <span>{selectedFont}</span>
            <ChevronDown className="w-3.5 h-3.5 flex-shrink-0" />
          </button>
          {fontOpen && (
            <div className="absolute z-20 top-full left-0 right-0 bg-white border border-brand-grey-dark shadow-lg max-h-52 overflow-y-auto">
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

        {/* Text color */}
        <div className="flex items-center gap-3">
          <label className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/60 whitespace-nowrap">
            Colour
          </label>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={textColor}
              onChange={(e) => handleTextColorChange(e.target.value)}
              className="w-8 h-8 cursor-pointer rounded border border-brand-grey-dark p-0.5 bg-white"
              title="Text colour"
            />
            <span className="font-mono text-xs text-brand-black/60">{textColor.toUpperCase()}</span>
          </div>
        </div>

        {/* Add Text */}
        <button
          onClick={addText}
          className="flex items-center gap-2 w-full px-4 py-2.5 border border-brand-grey-dark font-subheading text-xs font-semibold uppercase tracking-wide hover:border-brand-red hover:text-brand-red transition-colors"
        >
          <Type className="w-4 h-4" />
          Add Text
        </button>
      </div>

      {/* Clipart tools */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-1.5 font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/60">
            <Shapes className="w-3.5 h-3.5" />
            Clipart
          </p>
          {/* Clipart color */}
          <div className="flex items-center gap-2">
            <label className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/60 whitespace-nowrap">
              Colour
            </label>
            <input
              type="color"
              value={clipartColor}
              onChange={(e) => handleClipartColorChange(e.target.value)}
              className="w-7 h-7 cursor-pointer rounded border border-brand-grey-dark p-0.5 bg-white"
              title="Clipart colour"
            />
          </div>
        </div>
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
