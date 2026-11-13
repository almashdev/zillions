import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import type { Database } from "@/types/database";

const ROOT_DOMAIN = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "localhost:3000";
const ZILLIONS_SLUG = "zillions";

/**
 * Resolve the tenant slug or custom domain from the hostname.
 * Returns null if this is the root Zillions domain.
 */
function parseTenantIdentifier(
  hostname: string
): { type: "slug"; value: string } | { type: "custom_domain"; value: string } | null {
  // Strip www.
  const host = hostname.replace(/^www\./, "");

  // Exact match → root Zillions storefront
  const vercelUrl = process.env.VERCEL_URL; // per-deployment URL, e.g. "zillions-abc123-almash.vercel.app"
  const vercelProductionUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL; // stable alias, e.g. "zillions-one.vercel.app"
  if (
    host === ROOT_DOMAIN ||
    host === "zillions.ca" ||
    (vercelUrl && host === vercelUrl) ||
    (vercelProductionUrl && host === vercelProductionUrl)
  ) {
    return null;
  }

  // Subdomain of root domain → decorator free tier
  const rootWithoutPort = ROOT_DOMAIN.split(":")[0];
  if (host.endsWith(`.${rootWithoutPort}`)) {
    const slug = host.replace(`.${rootWithoutPort}`, "");
    return { type: "slug", value: slug };
  }

  // Anything else → custom domain (paid tier)
  return { type: "custom_domain", value: host };
}

export async function middleware(request: NextRequest) {
  const hostname = request.headers.get("host") ?? "";
  const tenantIdentifier = parseTenantIdentifier(hostname);

  // Build Supabase client
  const response = NextResponse.next({
    request: {
      headers: new Headers(request.headers),
    },
  });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Refresh auth session (keeps cookies up to date)
  await supabase.auth.getUser();

  let tenantId: string;
  let tenantSlug: string;
  let tenantPlan: string;
  let isZillions: boolean;

  if (!tenantIdentifier) {
    // Root Zillions storefront — look up the "zillions" tenant
    const { data: tenant } = await supabase
      .from("tenants")
      .select("id, slug, plan, is_active")
      .eq("slug", ZILLIONS_SLUG)
      .single();

    if (!tenant || !tenant.is_active) {
      return new NextResponse("Service unavailable", { status: 503 });
    }

    tenantId = tenant.id;
    tenantSlug = ZILLIONS_SLUG;
    tenantPlan = tenant.plan;
    isZillions = true;
  } else if (tenantIdentifier.type === "slug") {
    // Decorator subdomain
    const { data: tenant } = await supabase
      .from("tenants")
      .select("id, slug, plan, is_active")
      .eq("slug", tenantIdentifier.value)
      .single();

    if (!tenant) {
      return new NextResponse("Storefront not found", { status: 404 });
    }

    if (!tenant.is_active) {
      return new NextResponse("This storefront is inactive", { status: 410 });
    }

    tenantId = tenant.id;
    tenantSlug = tenant.slug;
    tenantPlan = tenant.plan;
    isZillions = false;
  } else {
    // Custom domain (paid tier)
    const { data: tenant } = await supabase
      .from("tenants")
      .select("id, slug, plan, is_active")
      .eq("custom_domain", tenantIdentifier.value)
      .single();

    if (!tenant) {
      return new NextResponse("Domain not configured", { status: 404 });
    }

    if (!tenant.is_active) {
      return new NextResponse("This storefront is inactive", { status: 410 });
    }

    if (tenant.plan !== "paid") {
      return new NextResponse("Custom domain requires paid plan", { status: 402 });
    }

    tenantId = tenant.id;
    tenantSlug = tenant.slug;
    tenantPlan = tenant.plan;
    isZillions = false;
  }

  // Inject tenant context as request headers
  // These headers are read in server components via getTenantFromHeaders()
  response.headers.set("x-tenant-id", tenantId);
  response.headers.set("x-tenant-slug", tenantSlug);
  response.headers.set("x-tenant-plan", tenantPlan);
  response.headers.set("x-is-zillions", isZillions ? "1" : "0");

  return response;
}

export const config = {
  matcher: [
    /*
     * Run middleware on all routes EXCEPT:
     * - _next/static (static files)
     * - _next/image (image optimization)
     * - favicon.ico, robots.txt, sitemap.xml
     * - /api/webhooks (Stripe webhooks — bypass auth)
     * - /api/cron (cron jobs — protected by CRON_SECRET header)
     */
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|api/webhooks|api/cron).*)",
  ],
};
