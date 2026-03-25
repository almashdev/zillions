#!/usr/bin/env node
/**
 * setup-supabase.js
 *
 * Configures Supabase auth settings, SMTP (Resend), and email templates for Zillions.
 *
 * Usage:
 *   SUPABASE_ACCESS_TOKEN=sbp_xxxx RESEND_API_KEY=re_xxxx node scripts/setup-supabase.js
 *
 * Get your Supabase access token at: https://supabase.com/dashboard/account/tokens
 * Get your Resend API key at: https://resend.com/api-keys
 */

const PROJECT_REF = "paiooahgaalwhhdwocel";
const SITE_URL = "https://zillions.ca";
const SMTP_FROM_NAME = "Almash";
const SMTP_FROM_EMAIL = "noreply@almash.ca";

const token = process.env.SUPABASE_ACCESS_TOKEN;
if (!token) {
  console.error("Set SUPABASE_ACCESS_TOKEN=sbp_xxxx before running.");
  console.error("Get it at: https://supabase.com/dashboard/account/tokens");
  process.exit(1);
}

const resendKey = process.env.RESEND_API_KEY;
if (!resendKey) {
  console.error("Set RESEND_API_KEY=re_xxxx before running.");
  console.error("Get it at: https://resend.com/api-keys");
  process.exit(1);
}

async function patch(path, body) {
  const res = await fetch(`https://api.supabase.com/v1/${path}`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${res.status} ${path}: ${text}`);
  return JSON.parse(text);
}

const year = new Date().getFullYear();

const CONFIRMATION_SUBJECT = "Confirm your Almash account";

const CONFIRMATION_BODY = `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;background:#0a0a0a;color:#fff;padding:40px 32px;">
  <div style="margin-bottom:32px;">
    <p style="font-size:22px;font-weight:700;letter-spacing:0.2em;margin:0 0 6px;color:#fff;">ALMASH</p>
    <p style="font-size:11px;color:rgba(255,255,255,0.35);margin:0;letter-spacing:0.05em;">Building practical businesses across services, commerce, and technology.</p>
  </div>
  <h1 style="font-size:24px;font-weight:700;letter-spacing:0.15em;margin:0 0 12px;">Confirm your email</h1>
  <p style="font-size:14px;color:rgba(255,255,255,0.6);line-height:1.6;margin:0 0 28px;">
    Click the button below to confirm your email address and activate your Almash account.
  </p>
  <a href="{{ .ConfirmationURL }}" style="display:inline-block;background:#cc0000;color:#fff;font-size:13px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;padding:14px 28px;text-decoration:none;">
    Confirm Email
  </a>
  <p style="margin-top:28px;font-size:12px;color:rgba(255,255,255,0.3);">
    If you didn't create an Almash account, you can safely ignore this email.
  </p>
  <hr style="border:none;border-top:1px solid rgba(255,255,255,0.1);margin:32px 0;" />
  <p style="font-size:11px;color:rgba(255,255,255,0.4);margin:0 0 10px;">
    Almash is a portfolio of companies built around real demand &mdash; one account across all of them:
  </p>
  <table style="width:100%;border-collapse:collapse;margin-bottom:12px;">
    <tr><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.5);width:110px;"><a href="https://zillions.ca" style="color:rgba(255,255,255,0.6);text-decoration:none;font-weight:700;">Zillions</a></td><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.3);">Custom merch &mdash; screen printing, embroidery &amp; print-on-demand</td></tr>
    <tr><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.5);"><a href="https://cleanguys.ca" style="color:rgba(255,255,255,0.6);text-decoration:none;font-weight:700;">Clean Guys</a></td><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.3);">Exterior property services &mdash; windows, gutters, pressure washing &amp; more</td></tr>
    <tr><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.5);"><a href="https://almashauto.ca" style="color:rgba(255,255,255,0.6);text-decoration:none;font-weight:700;">Almash Auto</a></td><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.3);">Private Mercedes rental fleet</td></tr>
    <tr><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.5);"><a href="https://ejar.ca" style="color:rgba(255,255,255,0.6);text-decoration:none;font-weight:700;">Ejar</a></td><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.3);">Peer-to-peer rental marketplace</td></tr>
    <tr><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.5);"><a href="https://tokenrocket.ca" style="color:rgba(255,255,255,0.6);text-decoration:none;font-weight:700;">TokenRocket</a></td><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.3);">Web3 marketing for token launches &amp; crypto projects</td></tr>
    <tr><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.5);"><a href="https://adrunners.ca" style="color:rgba(255,255,255,0.6);text-decoration:none;font-weight:700;">Ad Runners</a></td><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.3);">Door hanger printing &amp; distribution for local businesses</td></tr>
    <tr><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.5);"><a href="https://buybackprogram.ca" style="color:rgba(255,255,255,0.6);text-decoration:none;font-weight:700;">Buyback Program</a></td><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.3);">Buy and sell used phones</td></tr>
  </table>
  <p style="font-size:11px;color:rgba(255,255,255,0.3);margin:0 0 6px;">
    Sign in with this account at <a href="https://zillions.ca" style="color:rgba(255,255,255,0.5);text-decoration:none;">zillions.ca</a>, <a href="https://cleanguys.ca" style="color:rgba(255,255,255,0.5);text-decoration:none;">cleanguys.ca</a>, <a href="https://almashauto.ca" style="color:rgba(255,255,255,0.5);text-decoration:none;">almashauto.ca</a>, <a href="https://adrunners.ca" style="color:rgba(255,255,255,0.5);text-decoration:none;">adrunners.ca</a>, and <a href="https://buybackprogram.ca" style="color:rgba(255,255,255,0.5);text-decoration:none;">buybackprogram.ca</a>.
  </p>
  <p style="font-size:11px;color:rgba(255,255,255,0.2);margin:0;">
    &copy; ${year} Almash &bull; almash.ca
  </p>
</div>`;

const INVITE_SUBJECT = "You've been invited to join Almash";

const INVITE_BODY = `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;background:#0a0a0a;color:#fff;padding:40px 32px;">
  <div style="margin-bottom:32px;">
    <p style="font-size:22px;font-weight:700;letter-spacing:0.2em;margin:0 0 6px;color:#fff;">ALMASH</p>
    <p style="font-size:11px;color:rgba(255,255,255,0.35);margin:0;letter-spacing:0.05em;">Building practical businesses across services, commerce, and technology.</p>
  </div>
  <h1 style="font-size:24px;font-weight:700;letter-spacing:0.15em;margin:0 0 12px;">You're invited</h1>
  <p style="font-size:14px;color:rgba(255,255,255,0.6);line-height:1.6;margin:0 0 28px;">
    An account has been created for you. Click the button below to set your password and get started. Your login will work across all Almash services.
  </p>
  <a href="{{ .ConfirmationURL }}" style="display:inline-block;background:#cc0000;color:#fff;font-size:13px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;padding:14px 28px;text-decoration:none;">
    Set Password &amp; Sign In
  </a>
  <hr style="border:none;border-top:1px solid rgba(255,255,255,0.1);margin:32px 0;" />
  <p style="font-size:11px;color:rgba(255,255,255,0.4);margin:0 0 10px;">
    Almash is a portfolio of companies built around real demand &mdash; one account across all of them:
  </p>
  <table style="width:100%;border-collapse:collapse;margin-bottom:12px;">
    <tr><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.5);width:110px;"><a href="https://zillions.ca" style="color:rgba(255,255,255,0.6);text-decoration:none;font-weight:700;">Zillions</a></td><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.3);">Custom merch &mdash; screen printing, embroidery &amp; print-on-demand</td></tr>
    <tr><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.5);"><a href="https://cleanguys.ca" style="color:rgba(255,255,255,0.6);text-decoration:none;font-weight:700;">Clean Guys</a></td><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.3);">Exterior property services &mdash; windows, gutters, pressure washing &amp; more</td></tr>
    <tr><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.5);"><a href="https://almashauto.ca" style="color:rgba(255,255,255,0.6);text-decoration:none;font-weight:700;">Almash Auto</a></td><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.3);">Private Mercedes rental fleet</td></tr>
    <tr><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.5);"><a href="https://ejar.ca" style="color:rgba(255,255,255,0.6);text-decoration:none;font-weight:700;">Ejar</a></td><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.3);">Peer-to-peer rental marketplace</td></tr>
    <tr><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.5);"><a href="https://tokenrocket.ca" style="color:rgba(255,255,255,0.6);text-decoration:none;font-weight:700;">TokenRocket</a></td><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.3);">Web3 marketing for token launches &amp; crypto projects</td></tr>
    <tr><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.5);"><a href="https://adrunners.ca" style="color:rgba(255,255,255,0.6);text-decoration:none;font-weight:700;">Ad Runners</a></td><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.3);">Door hanger printing &amp; distribution for local businesses</td></tr>
    <tr><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.5);"><a href="https://buybackprogram.ca" style="color:rgba(255,255,255,0.6);text-decoration:none;font-weight:700;">Buyback Program</a></td><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.3);">Buy and sell used phones</td></tr>
  </table>
  <p style="font-size:11px;color:rgba(255,255,255,0.3);margin:0 0 6px;">
    Sign in with this account at <a href="https://zillions.ca" style="color:rgba(255,255,255,0.5);text-decoration:none;">zillions.ca</a>, <a href="https://cleanguys.ca" style="color:rgba(255,255,255,0.5);text-decoration:none;">cleanguys.ca</a>, <a href="https://almashauto.ca" style="color:rgba(255,255,255,0.5);text-decoration:none;">almashauto.ca</a>, <a href="https://adrunners.ca" style="color:rgba(255,255,255,0.5);text-decoration:none;">adrunners.ca</a>, and <a href="https://buybackprogram.ca" style="color:rgba(255,255,255,0.5);text-decoration:none;">buybackprogram.ca</a>.
  </p>
  <p style="font-size:11px;color:rgba(255,255,255,0.2);margin:0;">
    &copy; ${year} Almash &bull; almash.ca
  </p>
</div>`;

const RECOVERY_SUBJECT = "Reset your Almash password";

const RECOVERY_BODY = `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;background:#0a0a0a;color:#fff;padding:40px 32px;">
  <div style="margin-bottom:32px;">
    <p style="font-size:22px;font-weight:700;letter-spacing:0.2em;margin:0 0 6px;color:#fff;">ALMASH</p>
    <p style="font-size:11px;color:rgba(255,255,255,0.35);margin:0;letter-spacing:0.05em;">Building practical businesses across services, commerce, and technology.</p>
  </div>
  <h1 style="font-size:24px;font-weight:700;letter-spacing:0.15em;margin:0 0 12px;">Reset your password</h1>
  <p style="font-size:14px;color:rgba(255,255,255,0.6);line-height:1.6;margin:0 0 28px;">
    We received a request to reset your Almash account password. This one password resets your login across all Almash services. Click the button below — this link expires in 1 hour.
  </p>
  <a href="{{ .ConfirmationURL }}" style="display:inline-block;background:#cc0000;color:#fff;font-size:13px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;padding:14px 28px;text-decoration:none;">
    Reset Password
  </a>
  <p style="margin-top:28px;font-size:12px;color:rgba(255,255,255,0.3);">
    If you didn't request a password reset, you can safely ignore this email.
  </p>
  <hr style="border:none;border-top:1px solid rgba(255,255,255,0.1);margin:32px 0;" />
  <p style="font-size:11px;color:rgba(255,255,255,0.4);margin:0 0 10px;">
    Almash is a portfolio of companies built around real demand &mdash; one account across all of them:
  </p>
  <table style="width:100%;border-collapse:collapse;margin-bottom:12px;">
    <tr><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.5);width:110px;"><a href="https://zillions.ca" style="color:rgba(255,255,255,0.6);text-decoration:none;font-weight:700;">Zillions</a></td><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.3);">Custom merch &mdash; screen printing, embroidery &amp; print-on-demand</td></tr>
    <tr><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.5);"><a href="https://cleanguys.ca" style="color:rgba(255,255,255,0.6);text-decoration:none;font-weight:700;">Clean Guys</a></td><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.3);">Exterior property services &mdash; windows, gutters, pressure washing &amp; more</td></tr>
    <tr><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.5);"><a href="https://almashauto.ca" style="color:rgba(255,255,255,0.6);text-decoration:none;font-weight:700;">Almash Auto</a></td><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.3);">Private Mercedes rental fleet</td></tr>
    <tr><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.5);"><a href="https://ejar.ca" style="color:rgba(255,255,255,0.6);text-decoration:none;font-weight:700;">Ejar</a></td><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.3);">Peer-to-peer rental marketplace</td></tr>
    <tr><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.5);"><a href="https://tokenrocket.ca" style="color:rgba(255,255,255,0.6);text-decoration:none;font-weight:700;">TokenRocket</a></td><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.3);">Web3 marketing for token launches &amp; crypto projects</td></tr>
    <tr><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.5);"><a href="https://adrunners.ca" style="color:rgba(255,255,255,0.6);text-decoration:none;font-weight:700;">Ad Runners</a></td><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.3);">Door hanger printing &amp; distribution for local businesses</td></tr>
    <tr><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.5);"><a href="https://buybackprogram.ca" style="color:rgba(255,255,255,0.6);text-decoration:none;font-weight:700;">Buyback Program</a></td><td style="padding:3px 0;font-size:11px;color:rgba(255,255,255,0.3);">Buy and sell used phones</td></tr>
  </table>
  <p style="font-size:11px;color:rgba(255,255,255,0.3);margin:0 0 6px;">
    Sign in with this account at <a href="https://zillions.ca" style="color:rgba(255,255,255,0.5);text-decoration:none;">zillions.ca</a>, <a href="https://cleanguys.ca" style="color:rgba(255,255,255,0.5);text-decoration:none;">cleanguys.ca</a>, <a href="https://almashauto.ca" style="color:rgba(255,255,255,0.5);text-decoration:none;">almashauto.ca</a>, <a href="https://adrunners.ca" style="color:rgba(255,255,255,0.5);text-decoration:none;">adrunners.ca</a>, and <a href="https://buybackprogram.ca" style="color:rgba(255,255,255,0.5);text-decoration:none;">buybackprogram.ca</a>.
  </p>
  <p style="font-size:11px;color:rgba(255,255,255,0.2);margin:0;">
    &copy; ${year} Almash &bull; almash.ca
  </p>
</div>`;

async function main() {
  console.log(`Configuring Supabase project: ${PROJECT_REF}\n`);

  // 1. Set site URL and redirect URLs
  console.log("1. Setting site URL and redirect allowlist...");
  await patch(`projects/${PROJECT_REF}/config/auth`, {
    site_url: SITE_URL,
    uri_allow_list: [
      `${SITE_URL}/**`,
      "https://almash.ca/confirm",
      `${SITE_URL}/decorator/login`,
      `${SITE_URL}/account/orders`,
      `${SITE_URL}/decorator/dashboard`,
    ].join(","),
  });
  console.log("   Done.\n");

  // 2. Configure Resend SMTP
  console.log("2. Configuring Resend SMTP...");
  await patch(`projects/${PROJECT_REF}/config/auth`, {
    smtp_admin_email: SMTP_FROM_EMAIL,
    smtp_host: "smtp.resend.com",
    smtp_port: "465",
    smtp_user: "resend",
    smtp_pass: resendKey,
    smtp_sender_name: SMTP_FROM_NAME,
  });
  console.log(`   FROM: ${SMTP_FROM_NAME} <${SMTP_FROM_EMAIL}>\n`);

  // 3. Email subjects + templates (flat field names required by Supabase Management API)
  console.log("3. Setting email subjects and templates...");
  await patch(`projects/${PROJECT_REF}/config/auth`, {
    mailer_subjects_confirmation: CONFIRMATION_SUBJECT,
    mailer_subjects_invite: INVITE_SUBJECT,
    mailer_subjects_recovery: RECOVERY_SUBJECT,
    mailer_subjects_magic_link: "Your Almash sign-in link",
    mailer_subjects_email_change: "Confirm your new Almash email address",
    mailer_templates_confirmation_content: CONFIRMATION_BODY,
    mailer_templates_invite_content: INVITE_BODY,
    mailer_templates_recovery_content: RECOVERY_BODY,
  });
  console.log("   Done.\n");

  console.log("All done. Supabase is now configured for Zillions.");
  console.log(`Site URL: ${SITE_URL}`);
  console.log(`Email sender: ${SMTP_FROM_NAME} <${SMTP_FROM_EMAIL}> via Resend`);
  console.log("Email templates: confirmation, invite, recovery");
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
