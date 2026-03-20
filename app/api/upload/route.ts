import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { v4 as uuid } from "uuid";

const ALLOWED_TYPES = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/svg+xml",
  "application/pdf",
  "application/postscript", // .ai .eps
  "image/vnd.adobe.photoshop", // .psd
];

const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50MB

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const tenantId = formData.get("tenantId") as string | null;

    if (!file || !tenantId) {
      return NextResponse.json({ error: "Missing file or tenantId" }, { status: 400 });
    }

    // Validate type
    if (!ALLOWED_TYPES.includes(file.type) && !isAllowedExtension(file.name)) {
      return NextResponse.json(
        { error: `File type not allowed: ${file.type}` },
        { status: 400 }
      );
    }

    // Validate size
    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json({ error: "File exceeds 50MB limit" }, { status: 400 });
    }

    const supabase = await createServiceClient();
    const sessionId = uuid();
    const ext = file.name.split(".").pop() ?? "bin";
    const storagePath = `${tenantId}/${sessionId}/${uuid()}.${ext}`;

    const arrayBuffer = await file.arrayBuffer();
    const { error: uploadError } = await supabase.storage
      .from("design-uploads")
      .upload(storagePath, arrayBuffer, {
        contentType: file.type || "application/octet-stream",
        upsert: false,
      });

    if (uploadError) {
      console.error("[upload] Supabase storage error:", uploadError);
      return NextResponse.json({ error: "Storage upload failed" }, { status: 500 });
    }

    // Store metadata
    await supabase.from("design_uploads").insert({
      tenant_id: tenantId,
      customer_session_id: sessionId,
      file_url: storagePath,
      file_type: file.type,
      original_filename: file.name,
      file_size_bytes: file.size,
    });

    // Return a signed URL valid for 24h
    const { data: signedUrl } = await supabase.storage
      .from("design-uploads")
      .createSignedUrl(storagePath, 86400);

    return NextResponse.json({
      url: signedUrl?.signedUrl ?? storagePath,
      sessionId,
      path: storagePath,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

function isAllowedExtension(filename: string): boolean {
  const ext = filename.split(".").pop()?.toLowerCase();
  return ["ai", "eps", "psd", "pdf", "png", "jpg", "jpeg", "svg", "gif"].includes(ext ?? "");
}
