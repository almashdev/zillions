import { pickRelease } from "@almash/kit/whatsnew";
import { WhatsNew as Popup } from "@almash/kit/whatsnew/widget";
import "@almash/kit/whatsnew/whatsnew.css";
import { call } from "@/server/db";
import { markReleaseSeen } from "./actions";
import { STAFF_NOTES } from "./notes";

const BTN = "font-subheading text-xs uppercase tracking-widest border border-white/60 px-3 py-2 hover:border-brand-red hover:text-brand-red transition-colors duration-200";

// The "What's new" link in the staff menu bar; the pop-up opens by itself once after a release this person has not seen.
export async function WhatsNew({ staffId }: { staffId: string }) {
  const seen = await call<string[]>("staff_release_seen_list", staffId).catch(() => null);
  const pick = seen ? pickRelease(STAFF_NOTES, seen) : null;
  if (!pick) return null;
  return <Popup {...pick.latest} autoOpen={pick.autoOpen} onSeen={markReleaseSeen} className={BTN} />;
}
