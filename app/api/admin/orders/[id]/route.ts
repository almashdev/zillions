import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServiceClient } from "@/lib/supabase/server";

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

  const { error } = await supabase
    .from("orders")
    .update(update)
    .eq("id", params.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
