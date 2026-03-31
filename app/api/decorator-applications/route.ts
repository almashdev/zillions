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

    await sendDecoratorApplicationEmail({ businessName, email });

    return NextResponse.json({ id: data?.id, success: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
