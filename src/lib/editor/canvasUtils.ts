/**
 * Fabric.js canvas utilities.
 * All functions that interact with the Fabric.js Canvas instance.
 */

import type { Canvas as FabricCanvas, FabricImage, FabricObject } from "fabric";
import type { ProductPrintArea } from "@/types/database";

export interface PrintAreaBounds {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Calculate the pixel bounds of a print area on the canvas,
 * given the canvas dimensions.
 */
export function getPrintAreaBounds(
  area: ProductPrintArea,
  canvasWidth: number,
  canvasHeight: number
): PrintAreaBounds {
  return {
    left: (area.canvas_x_pct / 100) * canvasWidth,
    top: (area.canvas_y_pct / 100) * canvasHeight,
    width: (area.canvas_width_pct / 100) * canvasWidth,
    height: (area.canvas_height_pct / 100) * canvasHeight,
  };
}

/**
 * Draw the dashed print area boundary rectangle on the canvas.
 * This shows the customer the safe zone for their design.
 */
export async function drawPrintAreaBoundary(
  canvas: FabricCanvas,
  bounds: PrintAreaBounds
): Promise<void> {
  const { Rect } = await import("fabric");

  // Remove any existing boundary rect
  const existing = canvas.getObjects().find((o) => (o as unknown as { data?: { type?: string } }).data?.type === "print-area-boundary");
  if (existing) canvas.remove(existing);

  const rect = new Rect({
    left: bounds.left,
    top: bounds.top,
    width: bounds.width,
    height: bounds.height,
    fill: "transparent",
    stroke: "#cc0000",
    strokeWidth: 1.5,
    strokeDashArray: [6, 4],
    selectable: false,
    evented: false,
    data: { type: "print-area-boundary" },
  });

  canvas.add(rect);
  canvas.sendObjectToBack(rect);
}

/**
 * Load a design image URL onto the canvas, centered within the print area bounds.
 */
export async function loadDesignOntoCanvas(
  canvas: FabricCanvas,
  imageUrl: string,
  bounds: PrintAreaBounds
): Promise<FabricImage> {
  const { FabricImage } = await import("fabric");

  const img = await FabricImage.fromURL(imageUrl, { crossOrigin: "anonymous" });

  // Scale to fit within print area (maintain aspect ratio)
  const maxW = bounds.width * 0.8;
  const maxH = bounds.height * 0.8;
  const scaleX = maxW / img.width!;
  const scaleY = maxH / img.height!;
  const scale = Math.min(scaleX, scaleY);

  img.set({
    left: bounds.left + bounds.width / 2,
    top: bounds.top + bounds.height / 2,
    originX: "center",
    originY: "center",
    scaleX: scale,
    scaleY: scale,
    data: { type: "design" },
  });

  canvas.add(img);
  canvas.setActiveObject(img);
  canvas.renderAll();

  return img;
}

/**
 * Export the canvas as a PNG data URL (for order mockup).
 * The background product image is included.
 */
export function exportCanvasPNG(canvas: FabricCanvas): string {
  return canvas.toDataURL({
    format: "png",
    quality: 1,
    multiplier: 2, // 2× for retina quality
  });
}

/**
 * Get the design object from the canvas (if any).
 */
export function getDesignObject(canvas: FabricCanvas): FabricObject | null {
  return canvas.getObjects().find((o) => (o as unknown as { data?: { type?: string } }).data?.type === "design") ?? null;
}

/**
 * Remove the design from the canvas.
 */
export function removeDesign(canvas: FabricCanvas): void {
  const obj = getDesignObject(canvas);
  if (obj) {
    canvas.remove(obj);
    canvas.renderAll();
  }
}

/**
 * Get the position and scale of the design object.
 */
export function getDesignTransform(canvas: FabricCanvas): {
  left: number;
  top: number;
  scaleX: number;
  scaleY: number;
  angle: number;
} | null {
  const obj = getDesignObject(canvas);
  if (!obj) return null;

  return {
    left: obj.left ?? 0,
    top: obj.top ?? 0,
    scaleX: obj.scaleX ?? 1,
    scaleY: obj.scaleY ?? 1,
    angle: obj.angle ?? 0,
  };
}
