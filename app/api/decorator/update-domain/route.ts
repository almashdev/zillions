import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const serviceClient = await createServiceClient();

    const { data: tenant } = await serviceClient
      .from("tenants")
      .select("id, plan")
      .eq("owner_user_id", user.id)
      .single();

    if (!tenant) return NextResponse.json({ error: "Tenant not found" }, { status: 404 });
    if (tenant.plan !== "paid") {
      return NextResponse.json({ error: "Custom domains require the Pro plan" }, { status: 403 });
    }

    const { customDomain } = await request.json();
    const domain = typeof customDomain === "string" ? customDomain.trim() || null : null;

    const { error } = await serviceClient
      .from("tenants")
      .update({ custom_domain: domain })
      .eq("id", tenant.id);

    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
