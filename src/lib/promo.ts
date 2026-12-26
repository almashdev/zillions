/** The promo that runs today (0133): an Admin plans it under Promos, the site and the app show it, checkout takes its code. */
export interface Promo { code: string; headline: string; percent: number; min_subtotal_cents: number; ends_on: string }

const dayWords = (d: string) => new Intl.DateTimeFormat("en-CA", { month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
const dollars = (cents: number) => new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);

/** "Boxing Week: 15% off orders of $100 or more, until December 31." */
export const promoWords = (p: Promo): string =>
  `${p.headline}: ${p.percent}% off${p.min_subtotal_cents > 0 ? ` orders of ${dollars(p.min_subtotal_cents)} or more` : ""}, until ${dayWords(p.ends_on)}.`;

// The Admin page, the same words on the site and in the app
export interface PromoRow extends Promo { id: string; starts_on: string; state: "planned" | "on" | "ended"; by_email?: boolean; max_discount_cents?: number | null; orders: number; sales_cents: number; given_cents: number }
export const PROMO_STATE: Record<PromoRow["state"], string> = { planned: "Planned", on: "Running", ended: "Ended" };
export const PROMO_PURPOSE = "Plan a discount for a holiday or an event. The site and the app show it from the first day to the last day, and checkout takes the code. Each person can use it on one paid order. It does not change bundles or quotes, and it never adds up with the birthday and holiday discount of Rewards: the bigger one wins.";
export const GREETING_PURPOSE = "One email on the day of each holiday to customers who agreed to news and offers, with a small code and points.";
export const GREETING_NO_ADDRESS = "Nothing goes out yet: the emails need a full mailing address, with its postal code. Add it to the email group in Settings.";
export const promoDetail = (p: PromoRow): string =>
  `Code ${p.code}. ${dayWords(p.starts_on)} to ${dayWords(p.ends_on)}.${p.min_subtotal_cents > 0 ? ` Orders of ${dollars(p.min_subtotal_cents)} or more.` : ""}${p.max_discount_cents ? ` Up to ${dollars(p.max_discount_cents)}.` : ""}${p.by_email ? " Sent in the holiday greeting, not shown on the site." : ""} ${p.orders === 0 ? "No paid order yet." : `${p.orders} paid ${p.orders === 1 ? "order" : "orders"} for ${dollars(p.sales_cents)}, ${dollars(p.given_cents)} given off.`}`;
