import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { getTenantIdFromHeaders } from "@/lib/tenant";

/**
 * Accepts a base64-encoded canvas PNG and stores it in Supabase Storage.
 * Called from the client after fabric.js renders the mockup.
 * Returns a signed URL valid for 7 days.
 */
export async function POST(request: NextRequest) {
  try {
    const { dataUrl, orderId } = await request.json();

    if (!dataUrl || !dataUrl.startsWith("data:image/png;base64,")) {
      return NextResponse.json({ error: "Invalid data URL" }, { status: 400 });
    }

    const tenantId = await getTenantIdFromHeaders();
    const supabase = await createServiceClient();

    // Convert base64 to buffer
    const base64 = dataUrl.replace("data:image/png;base64,", "");
    const buffer = Buffer.from(base64, "base64");

    const storagePath = `${tenantId}/renders/${orderId ?? Date.now()}.png`;

    const { error: uploadError } = await supabase.storage
      .from("canvas-renders")
      .upload(storagePath, buffer, {
        contentType: "image/png",
        upsert: true,
      });

    if (uploadError) {
      console.error("[canvas-render] Upload error:", uploadError);
      return NextResponse.json({ error: "Failed to store render" }, { status: 500 });
    }

    const { data: signedUrl } = await supabase.storage
      .from("canvas-renders")
      .createSignedUrl(storagePath, 7 * 24 * 60 * 60); // 7 days

    return NextResponse.json({ url: signedUrl?.signedUrl ?? storagePath });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
