"use client";

import { useEffect, useMemo, useState, useCallback } from "react";
import type { Product, ProductPrintArea, PrintMethod, SpeedTier } from "@/types/database";
import type { TenantPricingRow, PrintSize } from "@/lib/pricing/types";
import {
  calculateLineItemPrice,
  getQtyNudge,
  getShippingStatus,
  getExpectedDeliveryRange,
} from "@/lib/pricing/engine";
import { effectiveSize, STITCH_BY_SIZE } from "@/lib/editor/print-size";
import { isBigSize } from "@/lib/sizes";
import { bigSizeExtra, decorationConfig, DESIGN_START, sizeExtraCents, startSize, usualMethod, withMarkup } from "@/lib/pricing/line";
import { useTenant } from "@/features/providers/TenantProvider";
import { inkOn, orderPlaces, placesWithArt } from "@/lib/editor/sides";
import { printBox, sideOf } from "@/lib/garments";
import { GarmentPicture } from "@/features/garment/GarmentPicture";
import { useDesigner } from "./useDesigner";
import { SideSelector } from "./SideSelector";
import { DesignUploader } from "./DesignUploader";
import { DesignTools } from "./DesignTools";
import { PictureTools, TOOL } from "./PictureTools";
import { PrintMethodSelector } from "./PrintMethodSelector";
import { ColorCountSelector } from "./ColorCountSelector";
import { StitchCountSelector } from "./StitchCountSelector";
import { PrintSizeSelector } from "./PrintSizeSelector";
import { SpeedSelector } from "./SpeedSelector";
import { PriceBreakdownPanel } from "./PriceBreakdownPanel";
import { UpsellSection } from "./UpsellSection";
import { useCartStore } from "@/lib/cart/cartStore";
import { useCurrency } from "@/lib/currency/context";
import { Crosshair, BringToFront, SendToBack, ShoppingCart, Trash2, Undo2 } from "lucide-react";
import { pill } from "@almash/kit/ui/pill";

const METHOD_NAME: Record<PrintMethod, string> = { screen_print: "Screen print", embroidery: "Embroidery", dtf: "DTF", dtg: "DTG" };
const list = (a: string[]) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`);

/** What a link into the designer carries (/product/<slug>?color=&qty=&method=): the choices made on the home page. */
export interface DesignLink { color?: string; quantity?: number; method?: string }

interface CanvasEditorProps {
  start?: DesignLink;
  product: Product;
  printAreas: ProductPrintArea[];
  tenantPricing: TenantPricingRow[] | null;
}

export function CanvasEditor({ product, printAreas, tenantPricing, start }: CanvasEditorProps) {
  const areas = useMemo(() => orderPlaces(printAreas), [printAreas]);
  const [selectedColor, setSelectedColor] = useState((product.variants.find((v) => v.color === start?.color) ?? product.variants[0])?.color ?? "");
  const variant = product.variants.find((v) => v.color === selectedColor), hex = variant?.color_hex ?? "#F2F2F2";
  const [holder, designer] = useDesigner(product.product_type, areas[0]?.location ?? "front", inkOn(hex));
  const { place: activeSide, art } = designer;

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
    product.available_methods.find((m) => m === start?.method) ?? usualMethod(product.product_type, product.available_methods)
  );
  const [colorCount, setColorCount] = useState<number>(DESIGN_START.colorCount);
  const [stitchCount, setStitchCount] = useState<number>(DESIGN_START.stitchCount);
  const [threadColors, setThreadColors] = useState<number>(DESIGN_START.threadColors);
  const [printSize, setPrintSize] = useState<PrintSize>(startSize(printMethod));

  // the shopper's own choices set the usual size and stitches; a change of side never does
  const pickMethod = (m: PrintMethod) => { setPrintMethod(m); setPrintSize(startSize(m)); setStitchCount(DESIGN_START.stitchCount); };
  const pickSize = (s: PrintSize) => { setPrintSize(s); setStitchCount((n) => STITCH_BY_SIZE[s] ?? n); };
  // Derived total quantity, drives pricing and bulk tier
  const pieces = Object.values(sizeBreakdown).reduce((sum, n) => sum + (n || 0), 0);
  // with no size chosen yet the panel shows the price of one piece, and the button says what is missing
  const quantity = Math.max(1, pieces);
  const [speedTier, setSpeedTier] = useState<SpeedTier>(DESIGN_START.speedTier);
  const [isAddingToCart, setIsAddingToCart] = useState(false);

  const addItem = useCartStore((s) => s.addItem);
  const { formatPrice } = useCurrency();

  // The sides that carry artwork are printed and priced, no other. Before there is any, the price is for the side in view.
  const printed = placesWithArt(areas, art), hasArt = printed.length > 0;
  const selectedLocations = hasArt ? printed : [activeSide];
  const labelOf = (l: string) => areas.find((a) => a.location === l)?.label ?? l;
  const notHere = areas.filter((a) => printed.includes(a.location) && !a.available_methods.includes(printMethod)).map((a) => a.label);
  // one print size a line: the widest printed side sets what is allowed
  const sizeArea = areas.filter((a) => selectedLocations.includes(a.location)).sort((a, b) => b.max_width_inches - a.max_width_inches)[0];
  const sizeInForce = effectiveSize(printSize, sizeArea);
  const view = sideOf(product.product_type, activeSide), box = printBox(product.product_type, activeSide);
  const files = art.flatMap((a) => (a.place === activeSide && a.url ? [{ url: a.url, name: a.name ?? "Your file" }] : []));
  const logo = art.findLast((a) => a.kind === "image")?.picture ?? null;

  // The same function the server prices the cart with (src/lib/pricing/line.ts)
  const config = decorationConfig(product, { color: selectedColor, sizes: sizeBreakdown, printMethod, locations: selectedLocations, printSize: sizeInForce, speedTier,
    colorCount: printMethod === "screen_print" ? colorCount : undefined, stitchCount, threadColors }, quantity);

  // a print shop store sells at the Zillions price plus its markup; the server charges the same (src/lib/pricing/line.ts)
  const { markup_pct: markupPct } = useTenant();
  const priceBreakdown = withMarkup(calculateLineItemPrice(
    product.product_type,
    config,
    speedTier,
    tenantPricing ?? undefined
  ), markupPct, quantity);

  const sizeExtra = sizeExtraCents(sizeBreakdown, markupPct) / 100, lineTotal = Math.round((priceBreakdown.lineTotal + sizeExtra) * 100) / 100;

  const qtyNudge = getQtyNudge(
    quantity,
    product.product_type,
    config,
    speedTier,
    tenantPricing ?? undefined,
    (b, q) => withMarkup(b, markupPct, q)
  );

  const shippingStatus = getShippingStatus(lineTotal);
  const [minDays, maxDays] = getExpectedDeliveryRange(speedTier);

  // Sync size breakdown when selected color changes (different colors may have different sizes)
  useEffect(() => {
    const sizes = product.variants.find((v) => v.color === selectedColor)?.sizes ?? [];
    setSizeBreakdown((prev) => {
      const next: Record<string, number> = {};
      sizes.forEach((s) => { next[s] = prev[s] ?? 0; });
      return next;
    });
  }, [selectedColor]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleAddToCart = async () => {
    if (!hasArt) { pill.error("Please upload a design, add text, or add clipart first."); return; }
    if (pieces === 0) { pill.error("Please enter how many you need of at least one size."); return; }

    setIsAddingToCart(true);
    try {
      // The files and the pictures are stored on the server (private) and the cart keeps only their addresses. The print shop
      // works from them: without them the text and where it goes would be lost, so nothing is added until they are safe.
      const sides = await designer.save(printed, hex);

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
          print_size: sizeInForce,
        },
        garmentUnitPrice: priceBreakdown.garmentUnitPrice,
        decorationPricePerPiece: priceBreakdown.decorationPricePerPiece,
        setupFees: Math.round((lineTotal - priceBreakdown.unitPrice * quantity) * 100) / 100,
        sizeExtra,
        unitPrice: priceBreakdown.unitPrice,
        lineTotal,
        speedTier,
        designFileUrl: sides.find((x) => x.files.length)?.files[0] ?? null,
        canvasRenderUrl: sides[0]?.render ?? null,
        sides,
        colorHex: hex,
      });

      pill.ok(`${product.name} added to cart!`);
    } catch (e) {
      pill.error(e instanceof Error ? e.message : "Your design could not be saved. Check your connection and try again.");
    } finally {
      setIsAddingToCart(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 xl:gap-16">
        {/* Left: Canvas */}
        <div className="flex min-w-0 flex-col gap-4">
          <SideSelector printAreas={areas} activeSide={activeSide} printed={printed} onSideChange={designer.setPlace} />

          {/* The garment, and the artwork on a clear canvas over it */}
          <div data-testid="design-stage" className="relative mx-auto aspect-square w-full max-w-[640px] overflow-hidden border border-brand-grey-dark bg-gradient-to-b from-white to-brand-grey">
            <GarmentPicture type={product.product_type} colour={hex} side={view} label={`${product.name} in ${selectedColor}, ${labelOf(activeSide).toLowerCase()}`} className="absolute inset-0 block h-full w-full">
              {box && <g transform={box.turn ? `rotate(${box.turn} ${box.x + box.w / 2} ${box.y + box.h / 2})` : undefined} fill="none" strokeWidth="1.4">
                <rect x={box.x} y={box.y} width={box.w} height={box.h} rx="3" stroke="#ffffff" strokeOpacity="0.85" />
                <rect x={box.x} y={box.y} width={box.w} height={box.h} rx="3" stroke="#cc0000" strokeDasharray="6 5" />
              </g>}
            </GarmentPicture>
            <div ref={holder} className="absolute inset-0" />
          </div>
          {/* under the picture, never on it: a hoodie reaches the bottom edge. Its line stays when the words go, so nothing moves */}
          {designer.over.some((p) => sideOf(product.product_type, p) === view)
            ? <p role="status" className="text-center font-body text-xs font-semibold text-brand-red">Larger than the box: a part will not be printed</p>
            : <p className={`text-center font-body text-xs text-brand-black/70 ${designer.ready && !art.some((a) => a.place === activeSide) ? "" : "invisible"}`}>Your design prints inside the dashed box</p>}

          {/* Color selector */}
          <div className="mx-auto w-full max-w-[640px]">
            <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/60 mb-2">
              Colour: <span className="text-brand-black">{selectedColor}</span>
            </p>
            <div role="group" aria-label="Garment colour" className="flex flex-wrap gap-3">
              {product.variants.map((v) => (
                <button
                  key={v.color}
                  onClick={() => setSelectedColor(v.color)}
                  type="button"
                  aria-label={v.color}
                  aria-pressed={selectedColor === v.color}
                  title={v.color}
                  className={`w-10 h-10 rounded-full border-2 transition-all ${
                    selectedColor === v.color
                      ? "border-brand-red ring-2 ring-brand-red ring-offset-2"
                      : "border-brand-black/15 hover:border-brand-black/40"
                  }`}
                  style={{ backgroundColor: v.color_hex }}
                />
              ))}
            </div>
          </div>

          <div role="group" aria-label="Change the design" className="mx-auto grid w-full max-w-[640px] grid-cols-[repeat(auto-fit,minmax(3.6rem,1fr))] gap-1.5">
            <button type="button" data-bm="sm" className={TOOL} disabled={!designer.canUndo} onClick={() => void designer.undo()}><Undo2 className="h-4 w-4" aria-hidden />Undo</button>
            <button type="button" data-bm="sm" className={TOOL} disabled={!designer.picked} onClick={designer.centre}><Crosshair className="h-4 w-4" aria-hidden />Centre</button>
            <button type="button" data-bm="sm" className={TOOL} disabled={!designer.picked} onClick={() => designer.layer("front")}><BringToFront className="h-4 w-4" aria-hidden />To front</button>
            <button type="button" data-bm="sm" className={TOOL} disabled={!designer.picked} onClick={() => designer.layer("back")}><SendToBack className="h-4 w-4" aria-hidden />To back</button>
            <button type="button" data-bm="sm" className={TOOL} disabled={!designer.picked} onClick={() => designer.remove()}><Trash2 className="h-4 w-4" aria-hidden />Delete</button>
          </div>

          <PictureTools designer={designer} ink={inkOn(hex)} />
          <DesignUploader side={labelOf(activeSide)} files={files} onUploaded={designer.addUpload} onRemove={designer.remove} />
          <DesignTools designer={designer} ink={inkOn(hex)} />
        </div>

        {/* Right: Controls */}
        <div className="flex min-w-0 flex-col gap-6">
          {/* Product info */}
          <div>
            <p className="font-subheading text-sm text-brand-black/60 uppercase tracking-wide mb-1">
              {product.brand}
            </p>
            <h2 className="font-display text-4xl tracking-widest">Choose your options</h2>
          </div>

          {/* Size breakdown, qty per size */}
          {(variant?.sizes ?? []).length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/60">
                  Sizes &amp; Quantities
                </p>
                <p className="font-subheading text-xs font-semibold text-brand-black">
                  Total: {pieces} pcs
                </p>
              </div>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,8.75rem),1fr))] gap-2">
                {(variant?.sizes ?? []).map((size) => {
                  const step = "h-11 w-9 flex-shrink-0 font-subheading text-lg font-semibold hover:bg-brand-grey transition-colors grid place-items-center";
                  return (
                    <div key={size} className={`flex items-center border ${sizeBreakdown[size] ? "border-brand-black" : "border-brand-grey-dark"}`}>
                      <span className="min-w-11 flex-1 truncate px-2 font-subheading text-sm font-semibold uppercase">{size}</span>
                      <button type="button" onClick={() => updateSizeQty(size, (sizeBreakdown[size] ?? 0) - 1)} className={step} aria-label={`Decrease ${size}`}>-</button>
                      <input type="number" min={0} inputMode="numeric" aria-label={`${size} quantity`} value={sizeBreakdown[size] ?? 0}
                        onChange={(e) => { const n = parseInt(e.target.value, 10); updateSizeQty(size, isNaN(n) ? 0 : n); }}
                        onFocus={(e) => e.target.select()}
                        className="h-11 w-10 min-w-0 bg-transparent text-center font-subheading text-sm focus:outline-none focus:bg-brand-grey [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" />
                      <button type="button" onClick={() => updateSizeQty(size, (sizeBreakdown[size] ?? 0) + 1)} className={step} aria-label={`Increase ${size}`}>+</button>
                    </div>
                  );
                })}
              </div>
              {(variant?.sizes ?? []).some(isBigSize) && <p className="font-body text-xs text-brand-black/70 mt-2" data-testid="big-sizes">2XL and larger: {formatPrice(bigSizeExtra(markupPct))} more a piece.</p>}
            </div>
          )}

          {/* Print method */}
          <PrintMethodSelector
            availableMethods={product.available_methods}
            selected={printMethod}
            onChange={pickMethod}
          />

          {/* What is printed and priced follows the artwork */}
          <p className="font-body text-sm" data-testid="printed-on" role="status">
            {hasArt ? <>Printed on: <span className="font-semibold">{list(printed.map(labelOf))}</span>. {printed.length > 1 ? "Each side adds cost." : "Artwork on another side adds cost."}</> : <>The price is for artwork on one side: {labelOf(activeSide)}.</>}
          </p>
          {notHere.length > 0 && <p role="alert" className="border-l-4 border-brand-red bg-brand-grey px-3 py-2 font-body text-sm">{METHOD_NAME[printMethod]} does not go on: {list(notHere)}. Choose another print method, or take the artwork off that side.</p>}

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
                  Thread colours: {threadColors}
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
                <p className="font-body text-xs text-brand-black/60 mt-1">Number of thread colours in your design</p>
              </div>
            </>
          )}

          {/* Print size */}
          <PrintSizeSelector value={printSize} onChange={pickSize} printArea={sizeArea} />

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
            sizeExtra={sizeExtra}
            quantity={quantity}
            shippingStatus={shippingStatus}
            minDays={minDays}
            maxDays={maxDays}
          />

          {/* Add to cart */}
          <button data-bm="primary"
            onClick={handleAddToCart}
            disabled={isAddingToCart || !hasArt || notHere.length > 0} title={isAddingToCart ? 'One moment: this is still working.' : !hasArt ? 'Add your design first.' : notHere.length > 0 ? 'Choose a print method that goes on every side with artwork.' : undefined}
            className="flex items-center justify-center gap-3 w-full py-4 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <ShoppingCart className="w-5 h-5" />
            {isAddingToCart
              ? "Adding..."
              : pieces === 0 ? "Enter your sizes" : `Add to Cart (${formatPrice(lineTotal)})`}
          </button>

          {!hasArt && (
            <p className="text-center font-body text-xs text-brand-black/60">
              Upload a design, add text, or choose clipart above
            </p>
          )}
        </div>
      </div>

      {/* Upsell section */}
      {hasArt && <UpsellSection currentProductId={product.id} artwork={logo} colour={selectedColor} />}
    </div>
  );
}
