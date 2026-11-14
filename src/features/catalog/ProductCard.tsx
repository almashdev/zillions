"use client";

import Link from "next/link";
import Image from "next/image";
import { CurrencyPrice } from "@/features/ui/CurrencyPrice";
import type { Product } from "@/types/database";

interface ProductCardProps {
  product: Product;
}

export function ProductCard({ product }: ProductCardProps) {
  const firstVariant = product.variants[0];
  const firstImage = firstVariant?.images?.[0];

  return (
    <Link
      href={`/product/${product.slug}`}
      className="group flex flex-col bg-white border border-brand-grey-dark hover:border-brand-red hover:shadow-md transition-all"
    >
      {/* Image */}
      <div className="relative aspect-square bg-brand-grey overflow-hidden">
        {firstImage ? (
          <Image
            src={firstImage}
            alt={product.name}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className="object-cover group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="font-display text-5xl text-brand-grey-dark">
              {product.product_type === "t-shirt" && "👕"}
              {product.product_type === "hoodie" && "🧥"}
              {product.product_type === "crewneck" && "👕"}
              {(product.product_type === "hat-snapback" ||
                product.product_type === "hat-fitted" ||
                product.product_type === "hat-dad") && "🧢"}
              {product.product_type === "tote-bag" && "🛍️"}
              {product.product_type === "long-sleeve" && "👕"}
              {product.product_type === "polo" && "👕"}
              {product.product_type === "jacket" && "🧥"}
              {product.product_type === "promo" && "🎁"}
            </span>
          </div>
        )}

        {/* Color dots */}
        {product.variants.length > 1 && (
          <div className="absolute bottom-2 left-2 flex gap-1">
            {product.variants.slice(0, 5).map((v) => (
              <span
                key={v.color}
                title={v.color}
                className="w-3.5 h-3.5 rounded-full border border-white/30 shadow-sm"
                style={{ backgroundColor: v.color_hex }}
              />
            ))}
            {product.variants.length > 5 && (
              <span className="font-body text-xs text-white bg-black/75 px-1 rounded leading-3.5">
                +{product.variants.length - 5}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Info */}
      <div className="p-4 flex flex-col flex-1">
        <p className="font-subheading text-xs text-brand-black/60 uppercase tracking-wide mb-1">
          {product.brand}
        </p>
        <h3 className="font-subheading text-sm font-semibold uppercase tracking-wide leading-tight group-hover:text-brand-red transition-colors flex-1">
          {product.name}
        </h3>
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="font-body text-sm text-brand-black/60">
            from{" "}
            <CurrencyPrice amount={product.base_price} className="font-semibold text-brand-black" />
          </span>
          <div className="flex min-w-0 flex-wrap justify-end gap-1">
            {product.available_methods.map((m) => (
              <span
                key={m}
                className="font-subheading text-xs uppercase tracking-wide bg-brand-grey px-1.5 py-0.5 text-brand-black/60"
                title={m.replace("_", " ")}
              >
                {m === "screen_print"
                  ? "SP"
                  : m === "embroidery"
                  ? "EMB"
                  : m.toUpperCase()}
              </span>
            ))}
          </div>
        </div>
      </div>
    </Link>
  );
}
