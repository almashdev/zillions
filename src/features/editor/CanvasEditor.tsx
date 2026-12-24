"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import type { Canvas as FabricCanvas } from "fabric";
import type { Product, ProductPrintArea, PrintMethod, PrintLocation, SpeedTier } from "@/types/database";
import type { TenantPricingRow, PrintSize } from "@/lib/pricing/types";
import {
  calculateLineItemPrice,
  getQtyNudge,
  getShippingStatus,
  getExpectedDeliveryRange,
} from "@/lib/pricing/engine";
import { decorationConfig, DESIGN_START, withMarkup } from "@/lib/pricing/line";
import { useTenant } from "@/features/providers/TenantProvider";
import { getPrintAreaBounds, drawPrintAreaBoundary, loadDesignOntoCanvas, exportCanvasPNG } from "@/lib/editor/canvasUtils";
import { SideSelector } from "./SideSelector";
import { DesignUploader } from "./DesignUploader";
import { DesignTools } from "./DesignTools";
import { PrintMethodSelector } from "./PrintMethodSelector";
import { LocationSelector } from "./LocationSelector";
import { ColorCountSelector } from "./ColorCountSelector";
import { StitchCountSelector } from "./StitchCountSelector";
import { PrintSizeSelector } from "./PrintSizeSelector";
import { SpeedSelector } from "./SpeedSelector";
import { PriceBreakdownPanel } from "./PriceBreakdownPanel";
import { UpsellSection } from "./UpsellSection";
import { useCartStore } from "@/lib/cart/cartStore";
import { useCurrency } from "@/lib/currency/context";
import { ShoppingCart } from "lucide-react";
import { pill } from "@almash/kit/ui/pill";

const CANVAS_WIDTH = 500;
const CANVAS_HEIGHT = 500;

/** What a link into the designer carries (/product/<slug>?color=&qty=&method=): the choices made on the home page. */
export interface DesignLink { color?: string; quantity?: number; method?: string }

interface CanvasEditorProps {
  start?: DesignLink;
  product: Product;
  printAreas: ProductPrintArea[];
  tenantPricing: TenantPricingRow[] | null;
}

export function CanvasEditor({ product, printAreas, tenantPricing, start }: CanvasEditorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fabricRef = useRef<FabricCanvas | null>(null);

  // Editor state
  const [activeSide, setActiveSide] = useState<PrintLocation>(
    printAreas[0]?.location ?? "front"
  );
  const [designFileUrl, setDesignFileUrl] = useState<string | null>(null);
  const [selectedColor, setSelectedColor] = useState((product.variants.find((v) => v.color === start?.color) ?? product.variants[0])?.color ?? "");

  // Per-size quantity breakdown, total drives pricing
  const initBreakdown = () => {
    const sizes = (product.variants.find((v) => v.color === start?.color) ?? product.variants[0])?.sizes ?? [];
    const bd: Record<string, number> = {};
    sizes.forEach((s, i) => { bd[s] = i === Math.min(1, sizes.length - 1) ? start?.quantity ?? 24 : 0; }); // the second size (M usually), or the only one
    return bd;
  };
  const [sizeBreakdown, setSizeBreakdown] = useState<Record<string, number>>(initBreakdown);

  const updateSizeQty = useCallback((size: string, qty: number) => {
    setSizeBreakdown((prev) => ({ ...prev, [size]: Math.max(0, qty) }));
  }, []);

  const [printMethod, setPrintMethod] = useState<PrintMethod>(
    product.available_methods.find((m) => m === start?.method) ?? product.available_methods[0] ?? "screen_print"
  );
  const [selectedLocations, setSelectedLocations] = useState<PrintLocation[]>([
    printAreas[0]?.location ?? "front",
  ]);
  const [colorCount, setColorCount] = useState<number>(DESIGN_START.colorCount);
  const [stitchCount, setStitchCount] = useState<number>(DESIGN_START.stitchCount);
  const [threadColors, setThreadColors] = useState<number>(DESIGN_START.threadColors);
  const [printSize, setPrintSize] = useState<PrintSize>(DESIGN_START.printSize);

  // Auto-adjust stitch count when print size changes in embroidery mode
  const STITCH_BY_SIZE: Partial<Record<PrintSize, number>> = {
    small: 5000,
    medium: 8000,
    large: 12000,
  };
  // Derived total quantity, drives pricing and bulk tier
  const pieces = Object.values(sizeBreakdown).reduce((sum, n) => sum + (n || 0), 0);
  // with no size chosen yet the panel shows the price of one piece, and the button says what is missing
  const quantity = Math.max(1, pieces);
  const [speedTier, setSpeedTier] = useState<SpeedTier>(DESIGN_START.speedTier);
  const [isAddingToCart, setIsAddingToCart] = useState(false);
  const [hasCanvasContent, setHasCanvasContent] = useState(false);

  const addItem = useCartStore((s) => s.addItem);
  const { formatPrice } = useCurrency();

  const activePrintArea = printAreas.find((a) => a.location === activeSide);

  // The same function the server prices the cart with (src/lib/pricing/line.ts)
  const config = decorationConfig(product, { color: selectedColor, sizes: sizeBreakdown, printMethod, locations: selectedLocations, printSize, speedTier,
    colorCount: printMethod === "screen_print" ? colorCount : undefined, stitchCount, threadColors }, quantity);

  // a print shop store sells at the Zillions price plus its markup; the server charges the same (src/lib/pricing/line.ts)
  const { markup_pct: markupPct } = useTenant();
  const priceBreakdown = withMarkup(calculateLineItemPrice(
    product.product_type,
    config,
    speedTier,
    tenantPricing ?? undefined
  ), markupPct, quantity);

  const qtyNudge = getQtyNudge(
    quantity,
    product.product_type,
    config,
    speedTier,
    tenantPricing ?? undefined,
    (b, q) => withMarkup(b, markupPct, q)
  );

  const shippingStatus = getShippingStatus(priceBreakdown.subtotal);
  const [minDays, maxDays] = getExpectedDeliveryRange(speedTier);

  // Init Fabric.js canvas
  useEffect(() => {
    if (!canvasRef.current || fabricRef.current) return;

    let cancelled = false;

    (async () => {
      const { Canvas, FabricImage } = await import("fabric");
      if (cancelled || !canvasRef.current) return;

      const canvas = new Canvas(canvasRef.current, {
        width: CANVAS_WIDTH,
        height: CANVAS_HEIGHT,
        selection: true,
        preserveObjectStacking: true,
      });

      fabricRef.current = canvas;

      // Load product image as background
      const productImage = product.variants.find((v) => v.color === selectedColor)?.images?.[0];
      if (productImage) {
        const bg = await FabricImage.fromURL(productImage, { crossOrigin: "anonymous" });
        bg.scaleToWidth(CANVAS_WIDTH);
        bg.scaleToHeight(CANVAS_HEIGHT);
        bg.set({ selectable: false, evented: false, data: { type: "background" } });
        canvas.add(bg);
        canvas.sendObjectToBack(bg);
      }

      // Draw print area boundary
      if (activePrintArea) {
        const bounds = getPrintAreaBounds(activePrintArea, CANVAS_WIDTH, CANVAS_HEIGHT);
        await drawPrintAreaBoundary(canvas, bounds);
      }

      canvas.renderAll();
    })();

    return () => {
      cancelled = true;
      if (fabricRef.current) {
        fabricRef.current.dispose();
        fabricRef.current = null;
      }
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Update print area boundary when active side changes
  useEffect(() => {
    if (!fabricRef.current || !activePrintArea) return;
    const bounds = getPrintAreaBounds(activePrintArea, CANVAS_WIDTH, CANVAS_HEIGHT);
    drawPrintAreaBoundary(fabricRef.current, bounds);
  }, [activeSide, activePrintArea]);

  // Load design when URL changes
  useEffect(() => {
    if (!fabricRef.current || !designFileUrl || !activePrintArea) return;
    const bounds = getPrintAreaBounds(activePrintArea, CANVAS_WIDTH, CANVAS_HEIGHT);
    loadDesignOntoCanvas(fabricRef.current, designFileUrl, bounds);
  }, [designFileUrl, activePrintArea]);

  // Sync size breakdown when selected color changes (different colors may have different sizes)
  useEffect(() => {
    const sizes = product.variants.find((v) => v.color === selectedColor)?.sizes ?? [];
    setSizeBreakdown((prev) => {
      const next: Record<string, number> = {};
      sizes.forEach((s) => { next[s] = prev[s] ?? 0; });
      return next;
    });
  }, [selectedColor]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-update stitch count when print size changes in embroidery mode
  useEffect(() => {
    if (printMethod === "embroidery") {
      const suggested = STITCH_BY_SIZE[printSize];
      if (suggested !== undefined) setStitchCount(suggested);
    }
  }, [printSize, printMethod]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleDesignUploaded = useCallback((url: string) => {
    setDesignFileUrl(url);
    setHasCanvasContent(true);
  }, []);

  const handleAddToCart = useCallback(async () => {
    if (!designFileUrl && !hasCanvasContent) {
      pill.error("Please upload a design, add text, or add clipart first.");
      return;
    }
    if (selectedLocations.length === 0) {
      pill.error("Please select at least one print location.");
      return;
    }
    if (pieces === 0) {
      pill.error("Please enter how many you need of at least one size.");
      return;
    }

    setIsAddingToCart(true);
    try {
      // Export canvas render
      let renderUrl: string | null = null;
      if (fabricRef.current) {
        const dataUrl = exportCanvasPNG(fabricRef.current);
        // The render is stored on the server (private) and the cart keeps only its address: a data URL in the cart
        // would fill the browser's storage after a few items.
        try {
          const form = new FormData();
          form.append("file", await (await fetch(dataUrl)).blob(), "render.png");
          form.append("kind", "render");
          const up = await fetch("/api/upload", { method: "POST", body: form });
          if (up.ok) renderUrl = ((await up.json()) as { url: string }).url;
        } catch {
          renderUrl = null;
        }
      }

      addItem({
        productId: product.id,
        sanmarStyle: product.sanmar_style,
        productName: product.name,
        productType: product.product_type,
        color: selectedColor,
        sizeBreakdown,
        quantity,
        printMethod,
        locations: selectedLocations,
        specs: {
          color_count: printMethod === "screen_print" ? colorCount : undefined,
          stitch_count: printMethod === "embroidery" ? stitchCount : undefined,
          thread_colors: printMethod === "embroidery" ? threadColors : undefined,
          print_size: printSize,
        },
        garmentUnitPrice: priceBreakdown.garmentUnitPrice,
        decorationPricePerPiece: priceBreakdown.decorationPricePerPiece,
        setupFees: priceBreakdown.setupFees,
        unitPrice: priceBreakdown.unitPrice,
        lineTotal: priceBreakdown.lineTotal,
        speedTier,
        designFileUrl,
        canvasRenderUrl: renderUrl,
      });

      pill.ok(`${product.name} added to cart!`);
    } finally {
      setIsAddingToCart(false);
    }
  }, [
    designFileUrl, hasCanvasContent, selectedLocations, product, selectedColor, sizeBreakdown,
    quantity, pieces, printMethod, colorCount, stitchCount, threadColors, printSize, priceBreakdown,
    speedTier, addItem,
  ]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Breadcrumb */}
      <nav className="mb-6 font-body text-sm text-brand-black/60">
        <a href="/catalog" className="hover:text-brand-red">Catalog</a>
        <span className="mx-2">/</span>
        <span>{product.name}</span>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 xl:gap-16">
        {/* Left: Canvas */}
        <div className="flex flex-col gap-4">
          {/* Side selector */}
          <SideSelector
            printAreas={printAreas}
            activeSide={activeSide}
            onSideChange={setActiveSide}
          />

          {/* Canvas */}
          <div className="canvas-container border border-brand-grey-dark bg-brand-grey flex items-center justify-center">
            <canvas
              ref={canvasRef}
              id="product-canvas"
              className="block max-w-full"
              style={{ width: "100%", maxHeight: "500px", aspectRatio: "1/1" }}
            />
          </div>

          {/* Design uploader */}
          <DesignUploader
            onUploaded={handleDesignUploaded}
          />

          {/* Text + Clipart tools */}
          <DesignTools
            fabricRef={fabricRef}
            onContentAdded={() => setHasCanvasContent(true)}
          />
        </div>

        {/* Right: Controls */}
        <div className="flex flex-col gap-6">
          {/* Product info */}
          <div>
            <p className="font-subheading text-sm text-brand-black/60 uppercase tracking-wide mb-1">
              {product.brand}
            </p>
            <h2 className="font-display text-4xl tracking-widest">Design your {product.name}</h2>
          </div>

          {/* Color selector */}
          <div>
            <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/60 mb-2">
              Color: <span className="text-brand-black">{selectedColor}</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {product.variants.map((v) => (
                <button
                  key={v.color}
                  onClick={() => setSelectedColor(v.color)}
                  title={v.color}
                  className={`w-8 h-8 rounded-full border-2 transition-all ${
                    selectedColor === v.color
                      ? "border-brand-red scale-110"
                      : "border-white/20 hover:border-brand-black/30"
                  }`}
                  style={{ backgroundColor: v.color_hex, boxShadow: "0 0 0 1px rgba(0,0,0,0.1)" }}
                />
              ))}
            </div>
          </div>

          {/* Size breakdown, qty per size */}
          {(product.variants.find((v) => v.color === selectedColor)?.sizes ?? []).length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/60">
                  Sizes &amp; Quantities
                </p>
                <p className="font-subheading text-xs font-semibold text-brand-black">
                  Total: {quantity} pcs
                </p>
              </div>
              <div className="flex flex-col gap-1.5">
                {(product.variants.find((v) => v.color === selectedColor)?.sizes ?? []).map((size) => (
                  <div key={size} className="flex items-center gap-3">
                    <span className="font-subheading text-sm font-semibold uppercase w-8 flex-shrink-0">
                      {size}
                    </span>
                    <div className="flex items-center border border-brand-grey-dark">
                      <button
                        onClick={() => updateSizeQty(size, (sizeBreakdown[size] ?? 0) - 1)}
                        className="w-8 h-8 font-subheading font-semibold hover:bg-brand-grey transition-colors flex items-center justify-center"
                        aria-label={`Decrease ${size}`}
                      >
                        −
                      </button>
                      <input
                        type="number"
                        min={0}
                        aria-label={`${size} quantity`}
                        value={sizeBreakdown[size] ?? 0}
                        onChange={(e) => {
                          const n = parseInt(e.target.value, 10);
                          updateSizeQty(size, isNaN(n) ? 0 : n);
                        }}
                        className="w-14 h-8 text-center border-x border-brand-grey-dark font-subheading text-sm focus:outline-none focus:border-brand-black"
                      />
                      <button
                        onClick={() => updateSizeQty(size, (sizeBreakdown[size] ?? 0) + 1)}
                        className="w-8 h-8 font-subheading font-semibold hover:bg-brand-grey transition-colors flex items-center justify-center"
                        aria-label={`Increase ${size}`}
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Print method */}
          <PrintMethodSelector
            availableMethods={product.available_methods}
            selected={printMethod}
            onChange={setPrintMethod}
          />

          {/* Print locations */}
          <LocationSelector
            printAreas={printAreas}
            selected={selectedLocations}
            onChange={setSelectedLocations}
          />

          {/* Color count (screen print) */}
          {printMethod === "screen_print" && (
            <ColorCountSelector value={colorCount} onChange={setColorCount} />
          )}

          {/* Stitch count + thread colors (embroidery) */}
          {printMethod === "embroidery" && (
            <>
              <StitchCountSelector value={stitchCount} onChange={setStitchCount} />
              <div>
                <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/60 mb-2">
                  Thread Colors: {threadColors}
                </p>
                <div className="flex gap-1.5 flex-wrap">
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setThreadColors(n)}
                      className={`w-9 h-9 font-subheading text-sm font-semibold border transition-colors ${
                        threadColors === n
                          ? "bg-brand-black text-white border-brand-black"
                          : "border-brand-grey-dark hover:border-brand-red"
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
                <p className="font-body text-xs text-brand-black/60 mt-1">Number of thread colors in your design</p>
              </div>
            </>
          )}

          {/* Print size */}
          <PrintSizeSelector value={printSize} onChange={setPrintSize} printArea={activePrintArea} />

          {/* Qty nudge, jump to next tier */}
          {qtyNudge.nextTierQty && qtyNudge.savingsPerUnit > 0 && (
            <div className="flex items-start gap-2 p-2.5 bg-brand-grey border border-brand-grey-dark">
              <svg className="w-4 h-4 text-green-600 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 17h8m0 0V9m0 8l-8-8-4 4-6-6" /></svg>
              <p className="font-body text-xs text-brand-black/70 leading-relaxed">
                Add <span className="font-semibold text-brand-black">{qtyNudge.nextTierQty - quantity} more</span> to reach <span className="font-semibold text-brand-black">{qtyNudge.nextTierQty} units</span> and save <span className="font-semibold text-green-700">{formatPrice(qtyNudge.savingsPerUnit)}/pc</span>.{qtyNudge.lessInTotal > 0 && <span data-testid="less-in-total"> {qtyNudge.nextTierQty} cost {formatPrice(qtyNudge.lessInTotal)} less in total than {quantity}.</span>}
              </p>
            </div>
          )}

          {/* Speed */}
          <SpeedSelector value={speedTier} onChange={setSpeedTier} />

          {/* Price breakdown */}
          <PriceBreakdownPanel
            breakdown={priceBreakdown}
            quantity={quantity}
            shippingStatus={shippingStatus}
            minDays={minDays}
            maxDays={maxDays}
          />

          {/* Add to cart */}
          <button data-bm="primary"
            onClick={handleAddToCart}
            disabled={isAddingToCart || (!designFileUrl && !hasCanvasContent)} title={isAddingToCart ? 'One moment: this is still working.' : (!designFileUrl && !hasCanvasContent) ? 'Add your design first.' : undefined}
            className="flex items-center justify-center gap-3 w-full py-4 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <ShoppingCart className="w-5 h-5" />
            {isAddingToCart
              ? "Adding..."
              : pieces === 0 ? "Enter your sizes" : `Add to Cart (${formatPrice(priceBreakdown.lineTotal)})`}
          </button>

          {!designFileUrl && !hasCanvasContent && (
            <p className="text-center font-body text-xs text-brand-black/60">
              Upload a design, add text, or choose clipart above
            </p>
          )}
        </div>
      </div>

      {/* Upsell section */}
      {designFileUrl && (
        <UpsellSection
          currentProductId={product.id}
          designFileUrl={designFileUrl}
          tenantPricing={tenantPricing}
        />
      )}
    </div>
  );
}
