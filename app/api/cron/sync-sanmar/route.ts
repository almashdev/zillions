import { NextRequest, NextResponse } from "next/server";
import { syncSanMarCatalog } from "@/lib/sanmar/sync";

/**
 * Nightly SanMar catalog sync.
 * Triggered by Vercel Cron at 2am ET (6am UTC) daily.
 * Protected by CRON_SECRET header.
 *
 * vercel.json cron: { "path": "/api/cron/sync-sanmar", "schedule": "0 6 * * *" }
 */
export async function GET(request: NextRequest) {
  const authHeader = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await syncSanMarCatalog();

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
