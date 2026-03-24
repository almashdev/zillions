import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";

// GET /api/decorator/pricing — fetch tenant's custom pricing rows
export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const serviceClient = await createServiceClient();

    const { data: tenant } = await serviceClient
      .from("tenants")
      .select("id")
      .eq("owner_user_id", user.id)
      .single();

    if (!tenant) return NextResponse.json({ error: "Tenant not found" }, { status: 404 });

    const { data: rows } = await serviceClient
      .from("tenant_pricing")
      .select("*")
      .eq("tenant_id", tenant.id)
      .order("method")
      .order("qty_tier_min");

    return NextResponse.json({ rows: rows ?? [] });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

// POST /api/decorator/pricing — upsert a pricing row
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const serviceClient = await createServiceClient();

    const { data: tenant } = await serviceClient
      .from("tenants")
      .select("id")
      .eq("owner_user_id", user.id)
      .single();

    if (!tenant) return NextResponse.json({ error: "Tenant not found" }, { status: 404 });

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

    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

// DELETE /api/decorator/pricing — delete a pricing row by id
export async function DELETE(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await request.json();
    const serviceClient = await createServiceClient();

    // Verify the row belongs to this tenant before deleting
    const { data: tenant } = await serviceClient
      .from("tenants")
      .select("id")
      .eq("owner_user_id", user.id)
      .single();

    if (!tenant) return NextResponse.json({ error: "Tenant not found" }, { status: 404 });

    const { error } = await serviceClient
      .from("tenant_pricing")
      .delete()
      .eq("id", id)
      .eq("tenant_id", tenant.id);

    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
