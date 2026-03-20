import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

const ADMIN_EMAIL = "info@zillions.ca";

export async function POST(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user || user.email !== ADMIN_EMAIL) {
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

  // Notify applicant via almash.ca
  fetch("https://almash.ca/api/notify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      source: "zillions",
      type: "decorator_application_approved",
      to: application.email,
      name: application.business_name,
      data: {},
    }),
  }).catch((err) => console.error("[notify] Failed to send approval email:", err));

  redirect("/admin");
}
