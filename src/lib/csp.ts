/** The pages that show the card form. */
export const takesCards = (pathname: string): boolean => /^\/(order|pay)\//.test(pathname);
/** The content security policy of one page. The proxy sends it, and the daily check of the pay pages compares it with what visitors get. */
export function contentPolicy(pathname: string, nonce: string, dev = false): string {
  // Airwallex's payment form (REQ-064: card, Apple Pay and Google Pay in Airwallex's own frames) loads only on the pages that take a card
  const awx = takesCards(pathname) ? ' https://*.airwallex.com https://pay.google.com' : '';
  // the PDF pages: pdf.js reads some scanned pictures (JPEG 2000) with WebAssembly. Without it such a page shows blank.
  const wasm = /^\/(document\/|staff\/documents(\/|$)|staff\/supplier-prices|vendor\/pdfjs\/)/.test(pathname) ? " 'wasm-unsafe-eval'" : '';
  return [
    "default-src 'self'", `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://challenges.cloudflare.com${awx}${awx && ' https://applepay.cdn-apple.com'}${dev ? " 'unsafe-eval'" : ''}${wasm}`, "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:", "font-src 'self' data:", `connect-src 'self'${awx}`, `frame-src https://challenges.cloudflare.com${awx}`, "worker-src 'self'", "object-src 'none'", "base-uri 'none'",
    "form-action 'self'", pathname.startsWith('/partner-widget/') ? 'frame-ancestors *' : "frame-ancestors 'none'"
  ].join('; ');
}
