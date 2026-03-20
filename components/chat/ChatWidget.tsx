"use client";

import { useTenant } from "@/components/providers/TenantProvider";

// WhatsApp number pulled from tenant contact_phone.
// Falls back to the Zillions main number.
const ZILLIONS_WHATSAPP = "16475753377";

function toWhatsAppNumber(phone: string | null): string {
  if (!phone) return ZILLIONS_WHATSAPP;
  // Strip everything except digits
  return phone.replace(/\D/g, "");
}

export function ChatWidget() {
  const tenant = useTenant();
  const number = toWhatsAppNumber(tenant.contact_phone);
  const message = encodeURIComponent(
    `Hi${tenant.is_zillions ? "" : ` ${tenant.name}`}! I have a question about a custom order.`
  );
  const href = `https://wa.me/${number}?text=${message}`;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with us on WhatsApp"
      className="fixed bottom-6 right-6 z-50 w-14 h-14 bg-[#25D366] hover:bg-[#1ebe57] transition-colors rounded-full shadow-lg flex items-center justify-center"
    >
      {/* WhatsApp SVG icon */}
      <svg
        viewBox="0 0 32 32"
        fill="white"
        xmlns="http://www.w3.org/2000/svg"
        className="w-7 h-7"
        aria-hidden="true"
      >
        <path d="M16 3C9.373 3 4 8.373 4 15c0 2.385.668 4.61 1.832 6.5L4 29l7.75-1.813A11.938 11.938 0 0 0 16 27c6.627 0 12-5.373 12-12S22.627 3 16 3zm0 2c5.523 0 10 4.477 10 10s-4.477 10-10 10a9.94 9.94 0 0 1-5.09-1.395l-.364-.22-4.6 1.077 1.1-4.487-.237-.374A9.94 9.94 0 0 1 6 15c0-5.523 4.477-10 10-10zm-3.172 5.5c-.2 0-.523.075-.797.375-.274.3-1.047 1.022-1.047 2.492s1.07 2.89 1.22 3.09c.149.2 2.075 3.271 5.1 4.458.713.273 1.269.436 1.703.558.715.202 1.367.174 1.882.105.574-.076 1.766-.722 2.016-1.42.25-.699.25-1.298.175-1.423-.075-.125-.275-.2-.575-.35-.3-.15-1.766-.872-2.04-.972-.274-.1-.474-.15-.674.15-.2.299-.772.972-.947 1.172-.175.2-.35.224-.65.074-.3-.15-1.265-.466-2.41-1.486-.89-.793-1.49-1.773-1.665-2.073-.174-.3-.019-.462.131-.61.134-.134.3-.349.45-.524.149-.175.199-.3.299-.499.1-.2.05-.375-.025-.524-.075-.15-.674-1.622-.922-2.22-.244-.584-.49-.5-.674-.51a12.63 12.63 0 0 0-.574-.01z" />
      </svg>
    </a>
  );
}
