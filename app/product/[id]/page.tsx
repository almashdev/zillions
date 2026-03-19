import { notFound } from "next/navigation";
import { StorefrontLayout } from "@/components/layout/StorefrontLayout";
import { createClient } from "@/lib/supabase/server";
import { getTenantFromHeaders } from "@/lib/tenant";
import { getTenantPricingRows } from "@/lib/pricing/tenantPricing";
import { CanvasEditor } from "@/components/editor/CanvasEditor";
import type { Product, ProductPrintArea } from "@/types/database";

interface ProductPageProps {
  params: { id: string };
}

export default async function ProductPage({ params }: ProductPageProps) {
  const supabase = await createClient();
  const tenant = await getTenantFromHeaders();

  // Fetch product
  const { data: product } = await supabase
    .from("products")
    .select("*")
    .eq("id", params.id)
    .eq("is_active", true)
    .single();

  if (!product) notFound();

  // Fetch print areas for this product type
  const { data: printAreas } = await supabase
    .from("product_print_areas")
    .select("*")
    .eq("product_type", product.product_type);

  // Fetch tenant pricing (null = use Zillions base rates)
  const tenantPricing = await getTenantPricingRows(tenant.id);

  return (
    <StorefrontLayout>
      <CanvasEditor
        // @ts-expect-error supabase json fields
        product={product as Product}
        // @ts-expect-error supabase json fields
        printAreas={(printAreas ?? []) as ProductPrintArea[]}
        tenantPricing={tenantPricing}
        tenantId={tenant.id}
      />
    </StorefrontLayout>
  );
}
