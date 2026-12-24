"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Product } from "@/types/database";
import { useCurrency } from "@/lib/currency/context";
import { usualPlace } from "@/lib/garments";
import { GarmentPicture } from "@/features/garment/GarmentPicture";

interface UpsellSectionProps {
  currentProductId: string;
  /** The address of the customer's own picture, when they uploaded one a browser can show. */
  artwork: string | null;
  /** The colour they chose: a suggested product that comes in it is shown in it. */
  colour: string;
}

export function UpsellSection({ currentProductId, artwork, colour }: UpsellSectionProps) {
  const { formatPrice } = useCurrency();
  const [upsellProducts, setUpsellProducts] = useState<Product[]>([]);

  useEffect(() => {
    fetch(`/api/upsell?excludeId=${currentProductId}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.products) setUpsellProducts(data.products);
      })
      .catch(() => {});
  }, [currentProductId]);

  if (upsellProducts.length === 0) return null;

  return (
    <div className="mt-16 pt-10 border-t border-brand-grey-dark">
      <div className="text-center mb-8">
        <p className="label-red mb-2">{artwork ? "Your logo also looks great on" : "Your design also goes on"}</p>
        <h2 className="font-display text-4xl tracking-widest">More Products</h2>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {upsellProducts.map((product) => (
          <Link
            key={product.id}
            href={`/product/${product.slug}`}
            className="group border border-brand-grey-dark p-4 hover:border-brand-red hover:shadow-md transition-all text-center"
          >
            <div className="relative aspect-square bg-brand-grey mb-3 flex items-center justify-center overflow-hidden">
              <GarmentPicture type={product.product_type} colour={(product.variants.find((v) => v.color === colour) ?? product.variants[0])?.color_hex ?? "#F2F2F2"}
                artwork={artwork ? [{ src: artwork, place: usualPlace(product.product_type) }] : undefined} label={artwork ? `Your design on ${product.name}` : undefined} />
            </div>
            <h3 className="font-subheading text-xs font-semibold uppercase tracking-wide group-hover:text-brand-red transition-colors">
              {product.name}
            </h3>
            <p className="font-body text-xs text-brand-black/60 mt-1">
              from {formatPrice(product.base_price)}
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}
