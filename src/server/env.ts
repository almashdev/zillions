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
  /** Kept only for the test checkout page's signed events (no card runs on Stripe: owner rule 2026-11-24). */
  stripeWebhookSecret: e.STRIPE_WEBHOOK_SECRET,
  /** The card processor seam (kit payments/provider.ts): airwallex, off or fake (REQ-064: one joint Airwallex account). Unset:
   *  the test adapter with PAYMENTS_FAKE, else airwallex in production (off until its keys exist), else off. */
  paymentsProvider: e.PAYMENTS_PROVIDER || (flag(e.PAYMENTS_FAKE) ? 'fake' : e.APP_ENV === 'production' ? 'airwallex' : 'off'),
  /** Test adapter: no card network, the pay page settles the order through the signed webhook. Refused in production. */
  paymentsFake: flag(e.PAYMENTS_FAKE) && e.APP_ENV !== 'production',
  emailFake: flag(e.EMAIL_FAKE) && e.APP_ENV !== 'production',
  turnstileSecret: e.TURNSTILE_SECRET,
  // the bot check's public site key, read when the page is drawn (never a build constant; the old name still works)
  turnstileSiteKey: e.TURNSTILE_SITE_KEY || e['NEXT_PUBLIC_TURNSTILE_SITE_KEY'] || '',
  storage: { endpoint: e.STORAGE_ENDPOINT, bucket: e.STORAGE_BUCKET, accessKeyId: e.STORAGE_ACCESS_KEY_ID, secretAccessKey: e.STORAGE_SECRET_ACCESS_KEY, region: e.STORAGE_REGION ?? 'auto' },
  snsTopicArn: e.SES_SNS_TOPIC_ARN,
  /** signs the emails our mail worker hands to /api/webhooks/mail (REQ-142) */
  mailInSecret: e.MAIL_IN_SECRET ?? '',
  /** Test adapters for texts, IndexNow and Search Console: nothing leaves the server. Refused in production. */
  textsFake: flag(e.TEXTS_FAKE) && e.APP_ENV !== 'production',
  indexNowKey: e.INDEXNOW_KEY, indexNowFake: flag(e.INDEXNOW_FAKE) && e.APP_ENV !== 'production',
  /** SanMar Canada feed (REQ-029): the account number and the EDI email of the signed agreement. Unset: the sync stays off. */
  sanmar: { id: e.SANMAR_API_ID, password: e.SANMAR_API_PASSWORD, url: e.SANMAR_BULK_URL }, sanmarFake: flag(e.SANMAR_FAKE) && e.APP_ENV !== 'production',
  google: { clientId: e.GOOGLE_OAUTH_CLIENT_ID, clientSecret: e.GOOGLE_OAUTH_CLIENT_SECRET }, gscFake: flag(e.GSC_FAKE) && e.APP_ENV !== 'production',
  /** Device attestation of the app's forms (kit attest). Secrets stay here; mode, app ids and cert digests are the `attest` setting.
   *  The Apple App Attestation Root CA (PEM, `\n` allowed for newlines) and the Play Integrity service account (JSON) are deploy settings. */
  attestSecret: e.ATTEST_SECRET, appleAppAttestRootPem: (e.APPLE_APP_ATTEST_ROOT_PEM ?? '').replace(/\\n/g, '\n'), playIntegritySa: e.PLAY_INTEGRITY_SA,
  /** The break-glass admin page answers only when this is 1 (set it on the server while the hub is down, then unset it). */
  breakGlass: flag(e.BREAK_GLASS)
};
