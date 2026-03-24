import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";

const ADMIN_EMAIL = "info@zillions.ca";

// POST /api/admin/customers/import
// Body: { customers: Array<{ email, name, phone?, notes? }>, tenant_id? }
// Available to admin only (tenant check handled by decorator portal separately)
export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || user.email !== ADMIN_EMAIL) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const { customers, tenant_id } = body;

  if (!Array.isArray(customers) || customers.length === 0) {
    return NextResponse.json({ error: "customers array is required" }, { status: 400 });
  }

  const rows = customers.map((c: { email: string; name?: string; phone?: string; notes?: string }) => ({
    email: c.email,
    name: c.name ?? null,
    phone: c.phone ?? null,
    notes: c.notes ?? null,
    tenant_id: tenant_id ?? null,
    imported_by: user.id,
  }));

  const serviceClient = await createServiceClient();
  const { data, error } = await serviceClient
    .from("imported_customers")
    .upsert(rows, { onConflict: "email,tenant_id" })
    .select();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ imported: data?.length ?? 0 }, { status: 201 });
}
