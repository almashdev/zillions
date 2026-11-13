// The shared UI kit in the staff portal: one import for the pieces and the Zillions status tones.
import { registerTones } from "@almash/kit/ui";

registerTones({
  in_production: "ad-b--amber", shipped: "ad-b--dark", delivered: "ad-b--light", refunded: "ad-b--grey",
  contacted: "ad-b--amber", won: "ad-b--dark", lost: "ad-b--light", spam: "ad-b--grey",
  imported: "ad-b--grey", declined: "ad-b--light", withdrawn: "ad-b--grey", queued: "ad-b--wait", held: "ad-b--amber", connected: "ad-b--dark", not_connected: "ad-b--wait", error: "ad-b--red", ok: "ad-b--dark", late: "ad-b--red"
});
export { Badge, Card, Kv, PageHead, Tiles } from "@almash/kit/ui";
