// The shared UI kit in the staff portal: one import for the pieces and the Zillions status tones.
import { registerTones } from "@almash/kit/ui";

registerTones({
  in_production: "adm-b--amber", shipped: "adm-b--dark", delivered: "adm-b--light", refunded: "adm-b--grey",
  contacted: "adm-b--amber", won: "adm-b--dark", lost: "adm-b--light", spam: "adm-b--grey",
  imported: "adm-b--grey", declined: "adm-b--light", withdrawn: "adm-b--grey", queued: "adm-b--wait", held: "adm-b--amber", connected: "adm-b--dark", not_connected: "adm-b--wait", error: "adm-b--red", ok: "adm-b--dark", late: "adm-b--red"
});
export { Badge, Card, Kv, PageHead, Tiles } from "@almash/kit/ui";
// a link that does something (another page of the desk, a download): drawn as the portal's plain button
export const LINK_BTN = "inline-flex items-center min-h-11 px-4 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs hover:border-brand-red hover:text-brand-red";
