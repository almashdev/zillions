import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { name, brandColors, logoUrl } = await request.json();

    const updateData: Record<string, unknown> = { name, brand_colors: brandColors };
    if (logoUrl !== undefined) updateData.logo_url = logoUrl;

    const serviceClient = await createServiceClient();
    const { error } = await serviceClient
      .from("tenants")
      .update(updateData)
      .eq("owner_user_id", user.id);

    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
