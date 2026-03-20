import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { sendDecoratorApplicationEmail } from "@/lib/email/sendOrderConfirmation";
import type { PrintMethod } from "@/types/database";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      businessName, email, phone, decorationTypes, equipment, location, monthlyCapacity,
    } = body;

    if (!businessName || !email || !equipment || !location) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const supabase = await createServiceClient();

    const { data, error } = await supabase
      .from("decorator_applications")
      .insert({
        business_name: businessName,
        email,
        phone: phone ?? null,
        decoration_types: (decorationTypes as PrintMethod[]) ?? [],
        equipment,
        location,
        monthly_capacity: monthlyCapacity ? Number(monthlyCapacity) : null,
        status: "pending",
      })
      .select("id")
      .single();

    if (error) throw error;

    // Notify applicant and internal team via almash.ca
    await sendDecoratorApplicationEmail({ businessName, email });

    await fetch("https://almash.ca/api/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        source: "zillions",
        type: "decorator_application_internal",
        to: "info@zillions.ca",
        name: "Zillions Team",
        data: {
          business_name: businessName,
          email,
          location,
          equipment,
          decoration_types: decorationTypes,
        },
      }),
    }).catch((err) => console.error("[notify] Internal application notify failed:", err));

    return NextResponse.json({ id: data?.id, success: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
