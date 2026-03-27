const NOTIFY_URL = "https://almash.ca/api/notify";

async function notify(payload: Record<string, unknown>) {
  try {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (process.env.NOTIFY_SECRET) {
      headers["Authorization"] = `Bearer ${process.env.NOTIFY_SECRET}`;
    }
    const res = await fetch(NOTIFY_URL, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error(`[notify] Non-200 response (${res.status}):`, body);
    }
  } catch (err) {
    console.error("[notify] Failed to reach almash.ca/api/notify:", err);
  }
}

export async function sendOrderConfirmationEmail(params: {
  orderId: string;
  customerEmail: string;
  customerName: string;
  orderTotal: number;
  expectedDeliveryDate: string;
  tenantId: string;
  storeName?: string;
}) {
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
      store_name: params.storeName ?? "Zillions",
    },
  });
}

type OrderStatusEmailBase = {
  orderId: string;
  customerEmail: string;
  customerName: string;
  storeName: string;
};

export async function sendOrderInProductionEmail(params: OrderStatusEmailBase) {
  await notify({
    source: "zillions",
    type: "order_in_production",
    to: params.customerEmail,
    name: params.customerName,
    data: { order_id: params.orderId, store_name: params.storeName },
  });
}

export async function sendOrderShippedEmail(params: OrderStatusEmailBase & { trackingNumber?: string | null }) {
  await notify({
    source: "zillions",
    type: "order_shipped",
    to: params.customerEmail,
    name: params.customerName,
    data: {
      order_id: params.orderId,
      store_name: params.storeName,
      tracking_number: params.trackingNumber ?? null,
    },
  });
}

export async function sendOrderCompletedEmail(params: OrderStatusEmailBase) {
  await notify({
    source: "zillions",
    type: "order_completed",
    to: params.customerEmail,
    name: params.customerName,
    data: { order_id: params.orderId, store_name: params.storeName },
  });
}

export async function sendOrderCancelledEmail(params: OrderStatusEmailBase) {
  await notify({
    source: "zillions",
    type: "order_cancelled",
    to: params.customerEmail,
    name: params.customerName,
    data: { order_id: params.orderId, store_name: params.storeName },
  });
}

export async function sendOrderRefundedEmail(params: OrderStatusEmailBase) {
  await notify({
    source: "zillions",
    type: "order_refunded",
    to: params.customerEmail,
    name: params.customerName,
    data: { order_id: params.orderId, store_name: params.storeName },
  });
}

export async function sendQuoteSentEmail(params: {
  quoteId: string;
  customerEmail: string;
  customerName: string;
  storeName: string;
  decorationType?: string;
  colorCount?: number | null;
  stitchCount?: number | null;
  speedTier?: string | null;
  estimatedLow?: number | null;
  estimatedHigh?: number | null;
}) {
  await notify({
    source: "zillions",
    type: "quote_sent",
    to: params.customerEmail,
    name: params.customerName,
    data: {
      quote_id: params.quoteId,
      store_name: params.storeName,
      decoration_type: params.decorationType ?? null,
      color_count: params.colorCount ?? null,
      stitch_count: params.stitchCount ?? null,
      speed_tier: params.speedTier ?? null,
      estimated_low: params.estimatedLow ?? null,
      estimated_high: params.estimatedHigh ?? null,
    },
  });
}

export async function sendQuoteAcceptedEmail(params: {
  quoteId: string;
  customerEmail: string;
  customerName: string;
  storeName: string;
}) {
  await notify({
    source: "zillions",
    type: "quote_accepted",
    to: params.customerEmail,
    name: params.customerName,
    data: {
      quote_id: params.quoteId,
      store_name: params.storeName,
    },
  });
}

export async function sendDecoratorApplicationEmail(params: {
  businessName: string;
  email: string;
}) {
  await notify({
    source: "zillions",
    type: "decorator_application_received",
    to: params.email,
    name: params.businessName,
    data: {
      business_name: params.businessName,
      contact_email: params.email,
    },
  });
}

export async function sendDecoratorApprovedEmail(params: {
  businessName: string;
  email: string;
}) {
  await notify({
    source: "zillions",
    type: "decorator_approved",
    to: params.email,
    name: params.businessName,
    data: {
      business_name: params.businessName,
      portal_url: "https://zillions.ca/decorator/dashboard",
    },
  });
}

export async function sendSubscriptionUpgradedEmail(params: {
  email: string;
  businessName: string;
}) {
  await notify({
    source: "zillions",
    type: "subscription_upgraded",
    to: params.email,
    name: params.businessName,
    data: {
      business_name: params.businessName,
      plan: "paid",
    },
  });
}

export async function sendSubscriptionCancelledEmail(params: {
  email: string;
  businessName: string;
}) {
  await notify({
    source: "zillions",
    type: "subscription_cancelled",
    to: params.email,
    name: params.businessName,
    data: {
      business_name: params.businessName,
    },
  });
}

export async function sendStorefrontInquiryEmail(params: {
  decoratorEmail: string;
  decoratorBusinessName: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  message: string;
}) {
  await notify({
    source: "zillions",
    type: "storefront_inquiry",
    to: params.decoratorEmail,
    name: params.decoratorBusinessName,
    data: {
      store_name: params.decoratorBusinessName,
      customer_name: params.customerName,
      customer_email: params.customerEmail,
      customer_phone: params.customerPhone ?? null,
      message: params.message,
    },
  });
}

export async function sendPaymentFailedEmail(params: {
  customerEmail: string;
  customerName: string;
  storeName: string;
}) {
  await notify({
    source: "zillions",
    type: "payment_failed",
    to: params.customerEmail,
    name: params.customerName,
    data: {
      store_name: params.storeName,
    },
  });
}

export async function sendInvoiceSentEmail(params: {
  invoiceId: string;
  clientEmail: string;
  clientName: string;
  totalCad: number;
  storeName: string;
  lineItems: { description: string; amount: number }[];
}) {
  await notify({
    source: "zillions",
    type: "invoice_sent",
    to: params.clientEmail,
    name: params.clientName,
    data: {
      invoice_id: params.invoiceId,
      total_cad: params.totalCad,
      store_name: params.storeName,
      line_items: params.lineItems,
    },
  });
}

export async function sendInvoicePaidEmail(params: {
  invoiceId: string;
  clientEmail: string;
  clientName: string;
  totalCad: number;
  storeName: string;
  paymentMethod: string;
}) {
  await notify({
    source: "zillions",
    type: "invoice_paid",
    to: params.clientEmail,
    name: params.clientName,
    data: {
      invoice_id: params.invoiceId,
      total_cad: params.totalCad,
      store_name: params.storeName,
      payment_method: params.paymentMethod,
    },
  });
}

export async function sendNewStorefrontOrderEmail(params: {
  decoratorEmail: string;
  decoratorBusinessName: string;
  orderId: string;
  customerEmail: string;
  customerName: string;
  orderTotal: number;
}) {
  await notify({
    source: "zillions",
    type: "new_storefront_order",
    to: params.decoratorEmail,
    name: params.decoratorBusinessName,
    data: {
      order_id: params.orderId,
      customer_email: params.customerEmail,
      customer_name: params.customerName,
      order_total: params.orderTotal,
    },
  });
}

// Legacy alias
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
