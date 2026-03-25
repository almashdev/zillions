import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@/types/database";

/**
 * Handles Supabase email confirmation redirects.
 * After verifying the token, routes the user to the right place:
 *   - Decorator (owns a tenant) → /decorator/dashboard
 *   - Customer → /account/orders
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const token_hash = searchParams.get("token_hash");
  const type = searchParams.get("type");

  if (token_hash && type) {
    const cookieStore = await cookies();
    const supabase = createServerClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          },
        },
      }
    );

    const { error } = await supabase.auth.verifyOtp({
      type: type as "signup" | "invite" | "recovery" | "email",
      token_hash,
    });

    if (!error) {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const { data: tenant } = await supabase
          .from("tenants")
          .select("id")
          .eq("owner_user_id", user.id)
          .maybeSingle();

        if (tenant) {
          return NextResponse.redirect(`${origin}/decorator/dashboard`);
        }
      }

      return NextResponse.redirect(`${origin}/account/orders`);
    }
  }

  // Invalid or expired token — send to home
  return NextResponse.redirect(`${origin}/`);
}
