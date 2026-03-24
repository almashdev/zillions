import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";

const ADMIN_EMAIL = "info@zillions.ca";
const ZILLIONS_SLUG = "zillions";

async function getAdminAndTenant() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || user.email !== ADMIN_EMAIL) return { user: null, tenant: null, serviceClient: null };

  const serviceClient = await createServiceClient();
  const { data: tenant } = await serviceClient
    .from("tenants")
    .select("id")
    .eq("slug", ZILLIONS_SLUG)
    .single();

  return { user, tenant, serviceClient };
}

export async function GET() {
  const { user, tenant, serviceClient } = await getAdminAndTenant();
  if (!user || !tenant || !serviceClient) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: rows } = await serviceClient
    .from("tenant_pricing")
    .select("*")
    .eq("tenant_id", tenant.id)
    .order("method")
    .order("qty_tier_min");

  return NextResponse.json({ rows: rows ?? [] });
}

export async function POST(request: NextRequest) {
  const { user, tenant, serviceClient } = await getAdminAndTenant();
  if (!user || !tenant || !serviceClient) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json();
  const { method, qty_tier_min, qty_tier_max, color_count, stitch_count, price_per_piece, setup_fee } = body;

  const { error } = await serviceClient
    .from("tenant_pricing")
    .upsert({
      tenant_id: tenant.id,
      method,
      qty_tier_min,
      qty_tier_max: qty_tier_max ?? null,
      color_count: color_count ?? null,
      stitch_count: stitch_count ?? null,
      price_per_piece,
      setup_fee: setup_fee ?? 0,
    }, { onConflict: "tenant_id,method,qty_tier_min,color_count,stitch_count" });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}

export async function DELETE(request: NextRequest) {
  const { user, tenant, serviceClient } = await getAdminAndTenant();
  if (!user || !tenant || !serviceClient) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await request.json();
  const { error } = await serviceClient
    .from("tenant_pricing")
    .delete()
    .eq("id", id)
    .eq("tenant_id", tenant.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
