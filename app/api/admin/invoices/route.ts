import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";

const ADMIN_EMAIL = "info@zillions.ca";

// GET /api/admin/invoices — list all invoices
export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || user.email !== ADMIN_EMAIL) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const serviceClient = await createServiceClient();
  const { data, error } = await serviceClient
    .from("invoices")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ invoices: data ?? [] });
}

// POST /api/admin/invoices — create a new invoice
export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || user.email !== ADMIN_EMAIL) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const { client_name, client_email, line_items, notes, tenant_id } = body;

  if (!client_name || !client_email || !Array.isArray(line_items) || line_items.length === 0) {
    return NextResponse.json({ error: "client_name, client_email, and line_items are required" }, { status: 400 });
  }

  const total_cad = line_items.reduce((sum: number, item: { amount: number }) => sum + Number(item.amount), 0);

  const serviceClient = await createServiceClient();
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
      tenant_id: tenant_id ?? null,
      created_by: user.id,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ invoice: data }, { status: 201 });
}
