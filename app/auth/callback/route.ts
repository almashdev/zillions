import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      // Email confirmed — send to almash.ca/confirm as a success landing page
      return NextResponse.redirect("https://almash.ca/confirm?confirmed=true");
    }
  }

  // Something went wrong — send to almash.ca/confirm with error flag
  return NextResponse.redirect("https://almash.ca/confirm?error=true");
}
