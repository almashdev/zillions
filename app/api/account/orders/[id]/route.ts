import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user || !user.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const service = await createServiceClient();

  const { data: order, error } = await service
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
    .eq("id", id)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  // Verify the order belongs to this user
  const ownsOrder =
    order.customer_email === user.email || order.customer_id === user.id;

  if (!ownsOrder) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return NextResponse.json({ order });
}
