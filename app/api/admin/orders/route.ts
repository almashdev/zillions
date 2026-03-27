import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServiceClient } from "@/lib/supabase/server";
import { sendOrderConfirmationEmail } from "@/lib/email/sendOrderConfirmation";

// POST /api/admin/orders - create a manual order for any tenant
export async function POST(req: NextRequest) {
  const cookieStore = await cookies();
  if (cookieStore.get("admin_auth")?.value !== "1") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const { tenant_id, customer_name, customer_email, customer_phone, items, notes, total_cad } = body;

  if (!customer_name || !customer_email || !Array.isArray(items) || items.length === 0 || !total_cad) {
    return NextResponse.json({ error: "customer_name, customer_email, items, and total_cad are required" }, { status: 400 });
  }

  const serviceClient = await createServiceClient();

  let resolvedTenantId = tenant_id;
  if (!resolvedTenantId) {
    const { data: t } = await serviceClient.from("tenants").select("id").eq("slug", "zillions").single();
    resolvedTenantId = t?.id;
  }

  const expectedDelivery = new Date();
  expectedDelivery.setDate(expectedDelivery.getDate() + 14);

  const subtotal = items.reduce((sum: number, item: { line_total: number }) => sum + Number(item.line_total), 0);

  const { data: order, error: orderError } = await serviceClient
    .from("orders")
    .insert({
      tenant_id: resolvedTenantId,
      customer_name,
      customer_email,
      customer_phone: customer_phone ?? null,
      customer_id: null,
      shipping_address: { line1: "Manual Order", city: "N/A", province: "N/A", postal_code: "N/A", country: "CA" },
      stripe_payment_intent_id: null,
      status: "confirmed",
      subtotal_cad: subtotal,
      setup_fees_cad: 0,
      shipping_cad: 0,
      total_cad: parseFloat(total_cad),
      speed_tier: "standard",
      expected_delivery_date: expectedDelivery.toISOString().split("T")[0],
      notes: notes ?? null,
    })
    .select("id")
    .single();

  if (orderError || !order) return NextResponse.json({ error: orderError?.message ?? "Failed" }, { status: 500 });

  const orderItems = items.map((item: {
    product_name: string;
    quantity: number;
    print_method?: string;
    line_total: number;
  }) => ({
    order_id: order.id,
    product_id: null as unknown as string,
    sanmar_style: null,
    product_name: item.product_name,
    color: "N/A",
    size: "N/A",
    quantity: item.quantity,
    print_method: (item.print_method ?? "screen_print") as "screen_print" | "embroidery" | "dtf" | "dtg",
    locations: [] as [],
    specs: { print_size: "medium" as const },
    garment_unit_price: 0,
    decoration_price_per_piece: 0,
    setup_fees: 0,
    unit_price: Number(item.line_total) / item.quantity,
    line_total: Number(item.line_total),
    design_file_url: null,
    canvas_render_url: null,
  }));

  const { error: itemsError } = await serviceClient.from("order_items").insert(orderItems);
  if (itemsError) return NextResponse.json({ error: itemsError.message }, { status: 500 });

  // Fetch tenant name for email
  const { data: tenant } = await serviceClient.from("tenants").select("name").eq("id", resolvedTenantId).maybeSingle();
  const expectedDelivery = new Date();
  expectedDelivery.setDate(expectedDelivery.getDate() + 14);
  await sendOrderConfirmationEmail({
    orderId: order.id,
    customerEmail: customer_email,
    customerName: customer_name,
    orderTotal: parseFloat(total_cad),
    expectedDeliveryDate: expectedDelivery.toISOString().split("T")[0],
    tenantId: resolvedTenantId,
    storeName: tenant?.name ?? "Zillions",
  });

  return NextResponse.json({ orderId: order.id }, { status: 201 });
}
