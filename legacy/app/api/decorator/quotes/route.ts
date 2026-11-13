import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { sendQuoteSentEmail } from "@/lib/email/sendOrderConfirmation";

// POST /api/decorator/quotes - create a quote manually
export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const serviceClient = await createServiceClient();
  const { data: tenant } = await serviceClient
    .from("tenants")
    .select("id, name")
    .eq("owner_user_id", user.id)
    .maybeSingle();

  if (!tenant) return NextResponse.json({ error: "No storefront found" }, { status: 404 });

  const body = await req.json();
  const { name, email, phone, product_type, quantity, method, notes, estimated_low, estimated_high } = body;

  if (!name || !email || !product_type || !quantity || !method) {
    return NextResponse.json({ error: "name, email, product_type, quantity, and method are required" }, { status: 400 });
  }

  const { data, error } = await serviceClient
    .from("quotes")
    .insert({
      tenant_id: tenant.id,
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

  await sendQuoteSentEmail({
    quoteId: data.id,
    customerEmail: email,
    customerName: name,
    storeName: tenant.name,
    estimatedLow: data.estimated_low,
    estimatedHigh: data.estimated_high,
  });

  return NextResponse.json({ quote: data }, { status: 201 });
}
