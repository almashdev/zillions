#!/usr/bin/env node
/**
 * setup-supabase.js
 *
 * Configures Supabase auth settings and email templates for Zillions.
 *
 * Usage:
 *   SUPABASE_ACCESS_TOKEN=sbp_xxxx node scripts/setup-supabase.js
 *
 * Get your access token at: https://supabase.com/dashboard/account/tokens
 */

const PROJECT_REF = "paiooahgaalwhhdwocel";
const SITE_URL = "https://zillions.ca";

const token = process.env.SUPABASE_ACCESS_TOKEN;
if (!token) {
  console.error("Set SUPABASE_ACCESS_TOKEN=sbp_xxxx before running.");
  console.error("Get it at: https://supabase.com/dashboard/account/tokens");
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

const CONFIRMATION_SUBJECT = "Confirm your Zillions account";

const CONFIRMATION_BODY = `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;background:#0a0a0a;color:#fff;padding:40px 32px;">
  <div style="margin-bottom:32px;">
    <img src="https://zillions.ca/zillions logo white.png" alt="Zillions" style="height:36px;width:auto;" />
  </div>
  <h1 style="font-size:24px;font-weight:700;letter-spacing:0.15em;margin:0 0 12px;">Confirm your email</h1>
  <p style="font-size:14px;color:rgba(255,255,255,0.6);line-height:1.6;margin:0 0 28px;">
    You're one step away from setting up your Zillions account. Click the button below to confirm your email address.
  </p>
  <a href="{{ .ConfirmationURL }}" style="display:inline-block;background:#cc0000;color:#fff;font-size:13px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;padding:14px 28px;text-decoration:none;">
    Confirm Email
  </a>
  <p style="margin-top:28px;font-size:12px;color:rgba(255,255,255,0.3);">
    If you didn't sign up for Zillions, you can safely ignore this email.
  </p>
  <hr style="border:none;border-top:1px solid rgba(255,255,255,0.1);margin:32px 0;" />
  <p style="font-size:11px;color:rgba(255,255,255,0.25);margin:0;">
    &copy; ${new Date().getFullYear()} Zillions &bull; zillions.ca
  </p>
</div>`;

const INVITE_SUBJECT = "You've been invited to Zillions";

const INVITE_BODY = `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;background:#0a0a0a;color:#fff;padding:40px 32px;">
  <div style="margin-bottom:32px;">
    <img src="https://zillions.ca/zillions logo white.png" alt="Zillions" style="height:36px;width:auto;" />
  </div>
  <h1 style="font-size:24px;font-weight:700;letter-spacing:0.15em;margin:0 0 12px;">You're invited</h1>
  <p style="font-size:14px;color:rgba(255,255,255,0.6);line-height:1.6;margin:0 0 28px;">
    An admin has created a Zillions decorator account for you. Click the button below to set your password and get started.
  </p>
  <a href="{{ .ConfirmationURL }}" style="display:inline-block;background:#cc0000;color:#fff;font-size:13px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;padding:14px 28px;text-decoration:none;">
    Set Password &amp; Sign In
  </a>
  <hr style="border:none;border-top:1px solid rgba(255,255,255,0.1);margin:32px 0;" />
  <p style="font-size:11px;color:rgba(255,255,255,0.25);margin:0;">
    &copy; ${new Date().getFullYear()} Zillions &bull; zillions.ca
  </p>
</div>`;

const RECOVERY_SUBJECT = "Reset your Zillions password";

const RECOVERY_BODY = `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;background:#0a0a0a;color:#fff;padding:40px 32px;">
  <div style="margin-bottom:32px;">
    <img src="https://zillions.ca/zillions logo white.png" alt="Zillions" style="height:36px;width:auto;" />
  </div>
  <h1 style="font-size:24px;font-weight:700;letter-spacing:0.15em;margin:0 0 12px;">Reset your password</h1>
  <p style="font-size:14px;color:rgba(255,255,255,0.6);line-height:1.6;margin:0 0 28px;">
    We received a request to reset your Zillions password. Click the button below. This link expires in 1 hour.
  </p>
  <a href="{{ .ConfirmationURL }}" style="display:inline-block;background:#cc0000;color:#fff;font-size:13px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;padding:14px 28px;text-decoration:none;">
    Reset Password
  </a>
  <p style="margin-top:28px;font-size:12px;color:rgba(255,255,255,0.3);">
    If you didn't request a password reset, ignore this email.
  </p>
  <hr style="border:none;border-top:1px solid rgba(255,255,255,0.1);margin:32px 0;" />
  <p style="font-size:11px;color:rgba(255,255,255,0.25);margin:0;">
    &copy; ${new Date().getFullYear()} Zillions &bull; zillions.ca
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
      `${SITE_URL}/decorator/login`,
      `${SITE_URL}/account/orders`,
      `${SITE_URL}/decorator/dashboard`,
    ].join(","),
  });
  console.log("   Done.\n");

  // 2. Email subjects
  console.log("2. Setting email subjects...");
  await patch(`projects/${PROJECT_REF}/config/auth`, {
    mailer_subjects: {
      confirmation: CONFIRMATION_SUBJECT,
      invite: INVITE_SUBJECT,
      recovery: RECOVERY_SUBJECT,
      magic_link: "Your Zillions sign-in link",
      email_change: "Confirm your new Zillions email",
    },
  });
  console.log("   Done.\n");

  // 3. Email templates
  console.log("3. Setting email templates...");
  await patch(`projects/${PROJECT_REF}/config/auth`, {
    mailer_templates: {
      confirmation: { content: CONFIRMATION_BODY },
      invite: { content: INVITE_BODY },
      recovery: { content: RECOVERY_BODY },
    },
  });
  console.log("   Done.\n");

  console.log("All done. Supabase is now configured for Zillions.");
  console.log(`Site URL: ${SITE_URL}`);
  console.log("Email templates: confirmation, invite, recovery");
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
