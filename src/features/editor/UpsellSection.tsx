"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Product } from "@/types/database";
import type { TenantPricingRow } from "@/lib/pricing/types";
import { useCurrency } from "@/lib/currency/context";

interface UpsellSectionProps {
  currentProductId: string;
  designFileUrl: string;
  tenantPricing: TenantPricingRow[] | null;
}

export function UpsellSection({ currentProductId, designFileUrl }: UpsellSectionProps) {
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
  const showDesign = !!designFileUrl && /\.(png|jpg)$/.test(designFileUrl);

  return (
    <div className="mt-16 pt-10 border-t border-brand-grey-dark">
      <div className="text-center mb-8">
        <p className="label-red mb-2">Your logo also looks great on</p>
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
              {showDesign ? (
                // the customer's own artwork (a PNG or JPEG they just uploaded), shown on each suggested product
                <img src={designFileUrl!} alt={`Your design on ${product.name}`} className="max-w-[55%] max-h-[55%] object-contain" />
              ) : (
                <span className="font-display text-2xl tracking-widest text-brand-black/60 px-2">{product.product_type.replace("-", " ")}</span>
              )}
            </div>
            <h3 className="font-subheading text-xs font-semibold uppercase tracking-wide group-hover:text-brand-red transition-colors">
              {product.name}
            </h3>
            <p className="font-body text-xs text-brand-black/40 mt-1">
              from {formatPrice(product.base_price)}
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}
