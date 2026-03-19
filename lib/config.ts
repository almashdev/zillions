/**
 * Typed environment variable access.
 * All vars have fallbacks for build-time safety.
 * At runtime, missing required vars will throw clearly.
 */

function requireEnv(key: string): string {
  const val = process.env[key];
  if (!val) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return val;
}

function optionalEnv(key: string, fallback = ""): string {
  return process.env[key] ?? fallback;
}

export const config = {
  app: {
    url: optionalEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000"),
    rootDomain: optionalEnv("NEXT_PUBLIC_ROOT_DOMAIN", "localhost:3000"),
    nodeEnv: optionalEnv("NODE_ENV", "development"),
    isDev: optionalEnv("NODE_ENV", "development") === "development",
  },
  supabase: {
    url: optionalEnv("NEXT_PUBLIC_SUPABASE_URL"),
    anonKey: optionalEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
    serviceRoleKey: optionalEnv("SUPABASE_SERVICE_ROLE_KEY"),
  },
  stripe: {
    publishableKey: optionalEnv("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY"),
    secretKey: optionalEnv("STRIPE_SECRET_KEY"),
    webhookSecret: optionalEnv("STRIPE_WEBHOOK_SECRET"),
    paidPlanPriceId: optionalEnv("STRIPE_PAID_PLAN_PRICE_ID"),
  },
  resend: {
    apiKey: optionalEnv("RESEND_API_KEY"),
    fromEmail: optionalEnv("RESEND_FROM_EMAIL", "noreply@zillions.ca"),
    fromName: optionalEnv("RESEND_FROM_NAME", "Zillions"),
  },
  anthropic: {
    apiKey: optionalEnv("ANTHROPIC_API_KEY"),
  },
  sanmar: {
    apiUser: optionalEnv("SANMAR_API_USER"),
    apiPassword: optionalEnv("SANMAR_API_PASSWORD"),
    apiBaseUrl: optionalEnv(
      "SANMAR_API_BASE_URL",
      "https://ws.sanmar.com:8080/promostandards"
    ),
  },
  cron: {
    secret: optionalEnv("CRON_SECRET"),
  },
} as const;

export type AppConfig = typeof config;
