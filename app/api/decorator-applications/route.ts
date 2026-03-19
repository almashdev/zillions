import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { getTenantIdFromHeaders } from "@/lib/tenant";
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

    // Send confirmation to applicant
    await sendDecoratorApplicationEmail({ businessName, email });

    // Notify the owner
    const { Resend } = await import("resend");
    const resend = new Resend(process.env.RESEND_API_KEY ?? "");
    if (process.env.RESEND_API_KEY) {
      await resend.emails.send({
        from: `Zillions Platform <${process.env.RESEND_FROM_EMAIL ?? "noreply@zillions.ca"}>`,
        to: "info@zillions.ca",
        subject: `New Decorator Application: ${businessName}`,
        html: `<p><strong>${businessName}</strong> (${email}) applied to join the network.</p><p>Location: ${location}<br>Equipment: ${equipment}<br>Types: ${decorationTypes?.join(", ")}</p><p>Review in admin dashboard.</p>`,
      });
    }

    return NextResponse.json({ id: data?.id, success: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
