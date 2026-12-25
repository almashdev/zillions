import Link from "next/link";
import { CurrencyPrice } from "@/features/ui/CurrencyPrice";
import { GarmentFile } from "@/features/garment/GarmentPicture";
import type { Product } from "@/types/database";

interface ProductCardProps {
  product: Product;
}

export function ProductCard({ product }: ProductCardProps) {
  return (
    <Link
      href={`/product/${product.slug}`}
      className="group flex flex-col bg-white border border-brand-grey-dark hover:border-brand-red hover:shadow-md transition-all"
    >
      {/* Image */}
      <div className="relative aspect-square bg-brand-grey overflow-hidden">
        <div className="h-full w-full px-5 pt-2 pb-8 transition-transform duration-300 group-hover:scale-105">
          <GarmentFile type={product.product_type} colour={product.variants[0]?.color_hex ?? "#F2F2F2"} />
        </div>

        {/* Color dots */}
        {product.variants.length > 1 && (
          <div data-app="skip" className="absolute bottom-2 left-2 flex gap-1">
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
          <div data-app="skip" className="flex min-w-0 flex-wrap justify-end gap-1">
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
