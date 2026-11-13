import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServiceClient } from "@/lib/supabase/server";
import { sendQuoteSentEmail } from "@/lib/email/sendOrderConfirmation";

// POST /api/admin/quotes - create a quote manually for any tenant
export async function POST(req: NextRequest) {
  const cookieStore = await cookies();
  if (cookieStore.get("admin_auth")?.value !== "1") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const { tenant_id, name, email, phone, product_type, quantity, method, notes, estimated_low, estimated_high } = body;

  if (!name || !email || !product_type || !quantity || !method) {
    return NextResponse.json({ error: "name, email, product_type, quantity, and method are required" }, { status: 400 });
  }

  const serviceClient = await createServiceClient();

  let resolvedTenantId = tenant_id;
  if (!resolvedTenantId) {
    const { data: t } = await serviceClient.from("tenants").select("id").eq("slug", "zillions").single();
    resolvedTenantId = t?.id;
  }

  const { data, error } = await serviceClient
    .from("quotes")
    .insert({
      tenant_id: resolvedTenantId,
      name,
      email,
      phone: phone ?? null,
      product_type,
      quantity: parseInt(quantity),
      method,
      locations: [],
      color_count: null,
      stitch_count: null,
      print_size: "standard",
      speed_tier: "standard",
      file_url: null,
      notes: notes ?? null,
      estimated_low: estimated_low ? parseFloat(estimated_low) : null,
      estimated_high: estimated_high ? parseFloat(estimated_high) : null,
      status: "new",
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const { data: tenant } = await serviceClient.from("tenants").select("name").eq("id", resolvedTenantId).maybeSingle();
  await sendQuoteSentEmail({
    quoteId: data.id,
    customerEmail: email,
    customerName: name,
    storeName: tenant?.name ?? "Zillions",
    estimatedLow: data.estimated_low,
    estimatedHigh: data.estimated_high,
  });

  return NextResponse.json({ quote: data }, { status: 201 });
}
