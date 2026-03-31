import { NextRequest, NextResponse } from "next/server";
import { getTenantFromHeaders } from "@/lib/tenant";
import { sendStorefrontInquiryEmail } from "@/lib/email/sendOrderConfirmation";

export async function POST(request: NextRequest) {
  try {
    const { name, email, phone, message } = await request.json();

    if (!name || !email || !message) {
      return NextResponse.json({ error: "name, email, and message are required" }, { status: 400 });
    }

    const tenant = await getTenantFromHeaders();

    if (tenant.is_zillions) {
      // For Zillions, forward to the central Almash contact API
      const res = await fetch("https://almash.ca/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: "zillions",
          name,
          email,
          phone: phone ?? null,
          inquiry: message,
          form_data: {},
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? "Failed to send message");
      }
    } else {
      // For decorator storefronts, notify via almash.ca/api/notify → goes to decorator
      await sendStorefrontInquiryEmail({
        decoratorEmail: tenant.contact_email,
        decoratorBusinessName: tenant.name,
        customerName: name,
        customerEmail: email,
        customerPhone: phone,
        message,
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("[contact]", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
