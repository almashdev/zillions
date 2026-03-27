import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServiceClient } from "@/lib/supabase/server";
import { sendDecoratorApprovedEmail } from "@/lib/email/sendOrderConfirmation";
import { redirect } from "next/navigation";

export async function POST(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  const cookieStore = await cookies();
  if (cookieStore.get("admin_auth")?.value !== "1") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const serviceClient = await createServiceClient();

  const { data: application, error: fetchError } = await serviceClient
    .from("decorator_applications")
    .update({ status: "approved" })
    .eq("id", params.id)
    .select("business_name, email")
    .single();

  if (fetchError || !application) {
    return NextResponse.json({ error: "Application not found" }, { status: 404 });
  }

  await sendDecoratorApprovedEmail({
    businessName: application.business_name,
    email: application.email,
  });

  redirect("/admin");
}
