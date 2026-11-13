import 'server-only';

// Server-side configuration, read once. Secrets never leave the server; only NEXT_PUBLIC_* values reach the browser.
const e = process.env;
const flag = (v: string | undefined) => v === '1' || v === 'true';

export const env = {
  slug: 'zillions' as const,
  appEnv: e.APP_ENV ?? 'development',
  isProduction: e.APP_ENV === 'production',
  version: e.APP_VERSION ?? 'dev',
  databaseUrl: e.DATABASE_URL,
  /** The site's own origin when the settings row is not readable yet (build time). */
  origin: (e.SITE_ORIGIN ?? 'https://zillions.ink').replace(/\/$/, ''),
  rootDomain: e.ROOT_DOMAIN ?? 'zillions.ink',
  sessionSecret: e.SESSION_SECRET,
  visitorSalt: e.VISITOR_SALT ?? e.SESSION_SECRET ?? 'local',
  tickSecret: e.TICK_SECRET,
  hubInternalUrl: e.HUB_INTERNAL_URL,
  hubPublicUrl: e.HUB_PUBLIC_URL ?? 'https://hub.almash.ca',
  hubIssuer: e.HUB_ISSUER,
  internalKeys: { [e.INTERNAL_KEY_ID ?? '']: e.INTERNAL_KEY_SECRET, [e.INTERNAL_KEY_ID_NEXT ?? '']: e.INTERNAL_KEY_SECRET_NEXT } as Record<string, string | undefined>,
  hubCallKeyId: e.HUB_CALL_KEY_ID, hubCallSecret: e.HUB_CALL_SECRET,
  stripeSecretKey: e.STRIPE_SECRET_KEY, stripeWebhookSecret: e.STRIPE_WEBHOOK_SECRET,
  /** Test adapter: no card network, the pay page settles the order through the signed webhook. Refused in production. */
  paymentsFake: flag(e.PAYMENTS_FAKE) && e.APP_ENV !== 'production',
  emailFake: flag(e.EMAIL_FAKE) && e.APP_ENV !== 'production',
  resendKey: e.RESEND_API_KEY,
  turnstileSecret: e.TURNSTILE_SECRET,
  storage: { endpoint: e.STORAGE_ENDPOINT, bucket: e.STORAGE_BUCKET, accessKeyId: e.STORAGE_ACCESS_KEY_ID, secretAccessKey: e.STORAGE_SECRET_ACCESS_KEY, region: e.STORAGE_REGION ?? 'auto' },
  snsTopicArn: e.SES_SNS_TOPIC_ARN
};
