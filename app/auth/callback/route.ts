import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");

  const supabase = await createClient();

  // PKCE flow (magic links)
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect("https://almash.ca/confirm?confirmed=true");
    }
  }

  // OTP / email confirmation flow
  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: type as "email" | "signup" | "recovery" | "invite",
    });
    if (!error) {
      // Password reset — send to the reset password page (session is now active)
      if (type === "recovery") {
        return NextResponse.redirect(new URL("/account/reset-password", request.url));
      }
      return NextResponse.redirect("https://almash.ca/confirm?confirmed=true");
    }
  }

  return NextResponse.redirect("https://almash.ca/confirm?error=true");
}
