import { Resend } from "resend";
import { config } from "@/lib/config";

const resend = new Resend(config.resend.apiKey || "re_placeholder");

interface SendOrderConfirmationParams {
  orderId: string;
  customerEmail: string;
  customerName: string;
  orderTotal: number;
  expectedDeliveryDate: string;
  tenantId: string;
}

export async function sendOrderConfirmationEmail(params: SendOrderConfirmationParams) {
  const { orderId, customerEmail, customerName, orderTotal, expectedDeliveryDate } = params;

  if (!config.resend.apiKey) {
    console.warn("[email] RESEND_API_KEY not set — skipping order confirmation email");
    return;
  }

  await resend.emails.send({
    from: `${config.resend.fromName} <${config.resend.fromEmail}>`,
    to: customerEmail,
    subject: `Order Confirmed — #${orderId.slice(0, 8).toUpperCase()}`,
    html: `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:32px;">
        <h1 style="font-size:32px;letter-spacing:0.1em;color:#0a0a0a;text-transform:uppercase;">Order Confirmed</h1>
        <p style="color:#555;">Hi ${customerName},</p>
        <p style="color:#555;">Your order has been confirmed. We're getting started on it right away.</p>
        <div style="background:#f5f5f5;padding:24px;margin:24px 0;">
          <p style="margin:0 0 8px;font-size:12px;text-transform:uppercase;letter-spacing:0.1em;color:#888;">Order ID</p>
          <p style="margin:0;font-weight:600;font-size:16px;">#${orderId.slice(0, 8).toUpperCase()}</p>
          <p style="margin:16px 0 8px;font-size:12px;text-transform:uppercase;letter-spacing:0.1em;color:#888;">Total</p>
          <p style="margin:0;font-weight:600;font-size:16px;">CA$${orderTotal.toFixed(2)}</p>
          <p style="margin:16px 0 8px;font-size:12px;text-transform:uppercase;letter-spacing:0.1em;color:#888;">Expected Delivery</p>
          <p style="margin:0;font-weight:600;font-size:16px;">${expectedDeliveryDate}</p>
        </div>
        <p style="color:#555;font-size:13px;">Questions? Reply to this email or contact us at info@zillions.ca</p>
        <p style="color:#aaa;font-size:11px;margin-top:32px;">Zillions · Toronto, Canada</p>
      </div>
    `,
  });
}

export async function sendQuoteConfirmationEmail(params: {
  name: string;
  email: string;
  estimatedLow: number;
  estimatedHigh: number;
  tenantContactEmail: string;
}) {
  if (!config.resend.apiKey) {
    console.warn("[email] RESEND_API_KEY not set — skipping quote confirmation email");
    return;
  }

  await resend.emails.send({
    from: `${config.resend.fromName} <${config.resend.fromEmail}>`,
    to: params.email,
    subject: "Quote Received — Zillions",
    html: `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:32px;">
        <h1 style="font-size:32px;letter-spacing:0.1em;color:#0a0a0a;text-transform:uppercase;">Quote Received</h1>
        <p style="color:#555;">Hi ${params.name},</p>
        <p style="color:#555;">We've received your quote request. Based on the specs you provided, your estimated price range is:</p>
        <div style="background:#f5f5f5;padding:24px;margin:24px 0;text-align:center;">
          <p style="margin:0;font-size:28px;font-weight:700;color:#cc0000;">
            CA$${params.estimatedLow.toFixed(0)} – CA$${params.estimatedHigh.toFixed(0)}
          </p>
          <p style="margin:8px 0 0;font-size:12px;color:#888;">±15% based on final specs</p>
        </div>
        <p style="color:#555;">We'll be in touch shortly with a confirmed quote. If you have questions, contact us at ${params.tenantContactEmail}</p>
        <p style="color:#aaa;font-size:11px;margin-top:32px;">Zillions · Toronto, Canada</p>
      </div>
    `,
  });
}

export async function sendDecoratorApplicationEmail(params: {
  businessName: string;
  email: string;
}) {
  if (!config.resend.apiKey) {
    console.warn("[email] RESEND_API_KEY not set — skipping decorator application email");
    return;
  }

  await resend.emails.send({
    from: `${config.resend.fromName} <${config.resend.fromEmail}>`,
    to: params.email,
    subject: "Application Received — Zillions Partner Network",
    html: `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:32px;">
        <h1 style="font-size:28px;letter-spacing:0.1em;color:#0a0a0a;text-transform:uppercase;">Application Received</h1>
        <p style="color:#555;">Hi ${params.businessName},</p>
        <p style="color:#555;">We've received your application to join the Zillions partner network. Here's what happens next:</p>
        <h2 style="font-size:16px;text-transform:uppercase;letter-spacing:0.08em;color:#cc0000;margin-top:24px;">Free Tier</h2>
        <ul style="color:#555;padding-left:20px;">
          <li>Branded storefront at yourname.zillions.ca</li>
          <li>Full SanMar catalog with live canvas editor</li>
          <li>Set your own pricing — customers see your rates</li>
          <li>5% platform fee on every order</li>
        </ul>
        <h2 style="font-size:16px;text-transform:uppercase;letter-spacing:0.08em;color:#cc0000;margin-top:24px;">Paid Tier — $100/month</h2>
        <ul style="color:#555;padding-left:20px;">
          <li>Custom domain (yourshop.com) — zero Zillions branding</li>
          <li>Access to overflow orders from Zillions</li>
          <li>3% platform fee</li>
          <li>Priority support</li>
        </ul>
        <p style="color:#555;margin-top:24px;">We'll review your application and reach out within 48 hours.</p>
        <p style="color:#aaa;font-size:11px;margin-top:32px;">Zillions · info@zillions.ca · Toronto, Canada</p>
      </div>
    `,
  });
}
