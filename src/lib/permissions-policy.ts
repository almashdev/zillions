// What a page may ask the browser for. The staff portals may use the microphone (Speak buttons, REQ-112); no other page may. The
// card pages may open the payment sheet.
export const permissionsPolicy = (pathname: string, cards: boolean): string =>
  `camera=(), microphone=(${/^\/(staff|admin)(\/|$)/.test(pathname) ? "self" : ""}), geolocation=()${cards ? ', payment=(self "https://checkout.airwallex.com" "https://static.airwallex.com")' : ""}`;
