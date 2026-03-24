import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";

// POST /api/decorator/invoices/[id]/mark-paid
export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const serviceClient = await createServiceClient();
  const { data: tenant } = await serviceClient
    .from("tenants")
    .select("id")
    .eq("owner_user_id", user.id)
    .maybeSingle();

  if (!tenant) return NextResponse.json({ error: "No storefront found" }, { status: 404 });

  const { payment_method } = await req.json();
  if (!payment_method) {
    return NextResponse.json({ error: "payment_method is required" }, { status: 400 });
  }

  // Verify invoice belongs to this tenant
  const { data: invoice } = await serviceClient
    .from("invoices")
    .select("id, tenant_id")
    .eq("id", params.id)
    .maybeSingle();

  if (!invoice || invoice.tenant_id !== tenant.id) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }

  const { data, error } = await serviceClient
    .from("invoices")
    .update({ status: "paid", payment_method, paid_at: new Date().toISOString() })
    .eq("id", params.id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ invoice: data });
}
