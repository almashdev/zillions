import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import {
  sendOrderInProductionEmail,
  sendOrderShippedEmail,
  sendOrderCompletedEmail,
  sendOrderCancelledEmail,
} from "@/lib/email/sendOrderConfirmation";

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const serviceClient = await createServiceClient();

  // Get decorator's tenant
  const { data: tenant } = await serviceClient
    .from("tenants")
    .select("id, name")
    .eq("owner_user_id", user.id)
    .maybeSingle();

  if (!tenant) return NextResponse.json({ error: "No storefront found" }, { status: 404 });

  const { status, notes, tracking_number } = await request.json();

  const ALLOWED_STATUSES = ["in_production", "shipped", "completed", "cancelled"];
  if (status && !ALLOWED_STATUSES.includes(status)) {
    return NextResponse.json(
      { error: `Status must be one of: ${ALLOWED_STATUSES.join(", ")}` },
      { status: 400 }
    );
  }

  const update: Record<string, unknown> = {};
  if (status !== undefined) update.status = status;
  if (notes !== undefined) update.notes = notes;

  // Verify the order belongs to this decorator's tenant before updating
  const { data: order, error } = await serviceClient
    .from("orders")
    .update(update)
    .eq("id", params.id)
    .eq("tenant_id", tenant.id)
    .select("id, customer_email, customer_name, status")
    .single();

  if (error || !order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  if (status) {
    const base = {
      orderId: order.id,
      customerEmail: order.customer_email,
      customerName: order.customer_name ?? order.customer_email,
      storeName: tenant.name,
    };

    if (status === "in_production") await sendOrderInProductionEmail(base);
    else if (status === "shipped") await sendOrderShippedEmail({ ...base, trackingNumber: tracking_number ?? null });
    else if (status === "completed") await sendOrderCompletedEmail(base);
    else if (status === "cancelled") await sendOrderCancelledEmail(base);
  }

  return NextResponse.json({ ok: true });
}
