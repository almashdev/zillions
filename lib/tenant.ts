import { headers } from "next/headers";
import { createServiceClient } from "@/lib/supabase/server";
import type { TenantContext } from "@/types/database";

/**
 * Read tenant context from request headers (set by middleware).
 * Use in Server Components and API routes.
 */
export async function getTenantFromHeaders(): Promise<TenantContext> {
  const headersList = await headers();
  const tenantId = headersList.get("x-tenant-id");
  const tenantSlug = headersList.get("x-tenant-slug");
  const isZillions = headersList.get("x-is-zillions") === "1";

  if (!tenantId || !tenantSlug) {
    throw new Error("Tenant context missing from request headers. Is middleware running?");
  }

  const supabase = await createServiceClient();
  const { data: tenant, error } = await supabase
    .from("tenants")
    .select(
      "id, slug, name, plan, logo_url, brand_colors, contact_email, contact_phone, platform_fee_pct, stripe_account_id, is_active"
    )
    .eq("id", tenantId)
    .single();

  if (error || !tenant) {
    throw new Error(`Tenant not found: ${tenantId}`);
  }

  return {
    id: tenant.id,
    slug: tenant.slug,
    name: tenant.name,
    plan: tenant.plan,
    logo_url: tenant.logo_url,
    brand_colors: tenant.brand_colors as TenantContext["brand_colors"],
    contact_email: tenant.contact_email,
    contact_phone: tenant.contact_phone,
    platform_fee_pct: tenant.platform_fee_pct,
    stripe_account_id: tenant.stripe_account_id,
    is_active: tenant.is_active,
    is_zillions: isZillions,
  };
}

/**
 * Lightweight version — reads only from headers, no DB call.
 * Use when you only need the tenant ID (e.g. in API routes that do
 * their own DB queries anyway).
 */
export async function getTenantIdFromHeaders(): Promise<string> {
  const headersList = await headers();
  const tenantId = headersList.get("x-tenant-id");
  if (!tenantId) {
    throw new Error("Tenant ID missing from request headers");
  }
  return tenantId;
}

export async function isZillionsTenant(): Promise<boolean> {
  const headersList = await headers();
  return headersList.get("x-is-zillions") === "1";
}
