import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { sendInvoiceSentEmail } from "@/lib/email/sendOrderConfirmation";

// GET /api/decorator/invoices - list invoices for this decorator's tenant
export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const serviceClient = await createServiceClient();
  const { data: tenant } = await serviceClient
    .from("tenants")
    .select("id, plan")
    .eq("owner_user_id", user.id)
    .maybeSingle();

  if (!tenant) return NextResponse.json({ error: "No storefront found" }, { status: 404 });

  const { data, error } = await serviceClient
    .from("invoices")
    .select("*")
    .eq("tenant_id", tenant.id)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ invoices: data ?? [], plan: tenant.plan });
}

// POST /api/decorator/invoices - create invoice (free and paid tiers)
export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const serviceClient = await createServiceClient();
  const { data: tenant } = await serviceClient
    .from("tenants")
    .select("id, plan, name")
    .eq("owner_user_id", user.id)
    .maybeSingle();

  if (!tenant) return NextResponse.json({ error: "No storefront found" }, { status: 404 });

  const body = await req.json();
  const { client_name, client_email, line_items, notes } = body;

  if (!client_name || !client_email || !Array.isArray(line_items) || line_items.length === 0) {
    return NextResponse.json({ error: "client_name, client_email, and line_items are required" }, { status: 400 });
  }

  const total_cad = line_items.reduce((sum: number, item: { amount: number }) => sum + Number(item.amount), 0);

  const { data, error } = await serviceClient
    .from("invoices")
    .insert({
      client_name,
      client_email,
      line_items,
      notes: notes ?? null,
      total_cad,
      status: "unpaid",
      payment_method: null,
      tenant_id: tenant.id,
      created_by: user.id,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await sendInvoiceSentEmail({
    invoiceId: data.id,
    clientEmail: client_email,
    clientName: client_name,
    totalCad: total_cad,
    storeName: tenant.name,
    lineItems: line_items,
  });

  return NextResponse.json({ invoice: data }, { status: 201 });
}
