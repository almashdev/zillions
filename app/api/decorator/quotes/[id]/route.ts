import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { sendQuoteAcceptedEmail } from "@/lib/email/sendOrderConfirmation";

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { status } = await request.json();
  if (!status) return NextResponse.json({ error: "status is required" }, { status: 400 });

  const serviceClient = await createServiceClient();

  // Verify quote belongs to this decorator's tenant
  const { data: tenant } = await serviceClient
    .from("tenants")
    .select("id, name")
    .eq("owner_user_id", user.id)
    .maybeSingle();

  if (!tenant) return NextResponse.json({ error: "No storefront found" }, { status: 404 });

  const { data: quote, error } = await serviceClient
    .from("quotes")
    .update({ status })
    .eq("id", params.id)
    .eq("tenant_id", tenant.id)
    .select("id, email, name")
    .single();

  if (error || !quote) {
    return NextResponse.json({ error: error?.message ?? "Quote not found" }, { status: 404 });
  }

  if (status === "accepted") {
    await sendQuoteAcceptedEmail({
      quoteId: quote.id,
      customerEmail: quote.email,
      customerName: quote.name,
      storeName: tenant.name,
    });
  }

  return NextResponse.json({ ok: true });
}
