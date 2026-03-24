import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user || !user.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const service = await createServiceClient();

  const { data: orders, error } = await service
    .from("orders")
    .select(
      `
      id,
      tenant_id,
      customer_id,
      customer_email,
      customer_name,
      customer_phone,
      shipping_address,
      stripe_payment_intent_id,
      status,
      subtotal_cad,
      setup_fees_cad,
      shipping_cad,
      total_cad,
      speed_tier,
      expected_delivery_date,
      notes,
      created_at,
      updated_at,
      order_items (
        id,
        order_id,
        product_id,
        sanmar_style,
        product_name,
        color,
        size,
        quantity,
        print_method,
        locations,
        specs,
        garment_unit_price,
        decoration_price_per_piece,
        setup_fees,
        unit_price,
        line_total,
        design_file_url,
        canvas_render_url,
        created_at
      )
    `
    )
    .or(`customer_email.eq.${user.email},customer_id.eq.${user.id}`)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ orders: orders ?? [] });
}
