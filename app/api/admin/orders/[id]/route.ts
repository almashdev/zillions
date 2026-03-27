import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServiceClient } from "@/lib/supabase/server";
import { sendOrderStatusUpdateEmail } from "@/lib/email/sendOrderConfirmation";

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const cookieStore = await cookies();
  if (cookieStore.get("admin_auth")?.value !== "1") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { status, tenant_id, notes } = await request.json();
  const supabase = await createServiceClient();

  const update: Record<string, unknown> = {};
  if (status !== undefined) update.status = status;
  if (tenant_id !== undefined) update.tenant_id = tenant_id;
  if (notes !== undefined) update.notes = notes;

  const { data: order, error } = await supabase
    .from("orders")
    .update(update)
    .eq("id", params.id)
    .select("id, customer_email, customer_name, tenant_id, status")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Send status update email only when status changes to a customer-visible state
  if (status && order && ["confirmed", "in_production", "shipped", "completed", "cancelled"].includes(status)) {
    const { data: tenant } = await supabase
      .from("tenants")
      .select("name")
      .eq("id", order.tenant_id)
      .maybeSingle();

    await sendOrderStatusUpdateEmail({
      orderId: order.id,
      customerEmail: order.customer_email,
      customerName: order.customer_name ?? order.customer_email,
      newStatus: status,
      storeName: tenant?.name ?? "Zillions",
    });
  }

  return NextResponse.json({ ok: true });
}
