const NOTIFY_URL = "https://almash.ca/api/notify";

async function notify(payload: Record<string, unknown>) {
  try {
    await fetch(NOTIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    console.error("[notify] Failed to reach almash.ca/api/notify:", err);
  }
}

interface SendOrderConfirmationParams {
  orderId: string;
  customerEmail: string;
  customerName: string;
  orderTotal: number;
  expectedDeliveryDate: string;
  tenantId: string;
}

export async function sendOrderConfirmationEmail(params: SendOrderConfirmationParams) {
  await notify({
    source: "zillions",
    type: "order_confirmation",
    to: params.customerEmail,
    name: params.customerName,
    data: {
      order_id: params.orderId,
      order_total: params.orderTotal,
      expected_delivery_date: params.expectedDeliveryDate,
      tenant_id: params.tenantId,
    },
  });
}

export async function sendQuoteConfirmationEmail(params: {
  name: string;
  email: string;
  estimatedLow: number;
  estimatedHigh: number;
  tenantContactEmail: string;
}) {
  await notify({
    source: "zillions",
    type: "quote_confirmation",
    to: params.email,
    name: params.name,
    data: {
      estimated_low: params.estimatedLow,
      estimated_high: params.estimatedHigh,
      tenant_contact_email: params.tenantContactEmail,
    },
  });
}

export async function sendDecoratorApplicationEmail(params: {
  businessName: string;
  email: string;
}) {
  await notify({
    source: "zillions",
    type: "decorator_application",
    to: params.email,
    name: params.businessName,
    data: {},
  });
}
