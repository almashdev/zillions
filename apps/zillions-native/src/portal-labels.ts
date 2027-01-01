// Words the portals show, copied from the site (src/features/shop/labels.ts, claims.ts, orders and proofs). The test
// portal-labels.test.ts reads the site's files and fails when a word here is not there, so the two cannot drift.
export const JOB_STATUS: Record<string, string> = {
  unrouted: 'Needs a shop', routed: 'Routed', blanks_ordered: 'Blanks ordered', blanks_shipped: 'Blanks on the way', blanks_received: 'Blanks in',
  printing: 'Printing', printed: 'Printed', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled'
};
export const JOB_ISSUE: Record<string, string> = {
  out_of_stock: 'Blanks out of stock', no_shop: 'No shop can take it', no_blanks_source: 'No provider lists these blanks', capability: "Store's shop cannot do this method",
  misprint: 'Misprint', late: 'Late', damaged: 'Damaged', blanks_short: 'Blanks short or wrong', provider_problem: 'Provider problem', other: 'Problem'
};
/** The same status as the shop reads it. Finding the blanks is our work, so the shop is told that and not which provider failed. */
export const SHOP_JOB_STATUS: Record<string, string> = { ...JOB_STATUS, unrouted: 'New', routed: 'New, blanks to come' };
const SOURCING = ['out_of_stock', 'no_blanks_source', 'provider_problem'];
export const isSourcing = (issue: string | null) => !!issue && SOURCING.includes(issue);
export const shopIssue = (issue: string) => (isSourcing(issue) ? 'We are sourcing the blanks' : JOB_ISSUE[issue] ?? issue);
/** One line of a job's history: "po_sent" reads "Purchase order sent", "step:printing" reads "Printing". */
const EVENT: Record<string, string> = { created: 'Job made', routed: 'Given to a shop', artwork_approved: 'Artwork approved', po_checked: 'Purchase order checked', po_sent: 'Purchase order sent', po_confirmed: 'Purchase order confirmed', blanks_shipped: 'Blanks on the way',
  issue_cleared: 'Problem solved', note: 'Note', qc_photo: 'Photo added', qc_passed: 'Quality check passed', qc_waived: 'Quality check skipped', cancelled: 'Cancelled' };
const SAYS_ALL = ['artwork_approved', 'po_checked', 'po_sent', 'po_confirmed', 'blanks_shipped', 'qc_photo'];   // their note is a whole sentence: it stands alone
export const jobEvent = ({ kind, note }: { kind: string; note: string | null }) => {
  if (note && SAYS_ALL.includes(kind)) return note;
  const [what, of] = kind.split(':'), word = of ? (what === 'step' ? JOB_STATUS[of] : JOB_ISSUE[of]) ?? of.replaceAll('_', ' ') : EVENT[kind] ?? kind.replaceAll('_', ' ');
  return note ? `${word}: ${note}` : word;
};
/** The artwork is approved and the blanks are in the shop's hands. */
export const canPrint = (j: { status: string; ready_to_print: boolean }) => j.ready_to_print && ['blanks_received', 'printing'].includes(j.status);
export const METHOD: Record<string, string> = { screen_print: 'Screen printing', embroidery: 'Embroidery', dtf: 'DTF transfers', dtg: 'DTG' };
export const SHOP_STATUS: Record<string, string> = { applied: 'Applied', approved: 'Approved, setting up', active: 'Active', paused: 'Paused', ended: 'Ended', declined: 'Declined' };
export const PO_STATUS: Record<string, string> = { draft: 'Waiting for the artwork', sent: 'Sent', confirmed: 'Confirmed', shipped: 'Shipped', received: 'Received', problem: 'Problem', cancelled: 'Cancelled' };
export const PAYOUT_STATUS: Record<string, string> = { pending: 'Scheduled', held: 'On hold', sending: 'Sending', sent: 'Sent', failed: 'Failed', reversed: 'Reversed', canceled: 'Cancelled' };
export const SHOP_NEXT: Record<string, { to: string; label: string } | undefined> = {
  blanks_ordered: { to: 'blanks_received', label: 'Blanks received' }, blanks_shipped: { to: 'blanks_received', label: 'Blanks received' },
  blanks_received: { to: 'printing', label: 'Start printing' }, printing: { to: 'printed', label: 'Printed and checked' }, printed: { to: 'shipped', label: 'Shipped' }, shipped: { to: 'delivered', label: 'Delivered' }
};
export const PROVINCES = ['AB', 'BC', 'MB', 'NB', 'NL', 'NS', 'NT', 'NU', 'ON', 'PE', 'QC', 'SK', 'YT'];
export const REWARD_STATUS: Record<string, string> = { waiting: 'Waiting for their first jobs', due: 'Due to pay', paid: 'Paid', void: 'Not paid' };
export const CLAIM_KIND: Record<string, string> = { misprint: 'Print problem', damaged: 'Arrived damaged', wrong_item: 'Wrong item, colour or design', missing: 'Pieces missing', sizing: 'Wrong sizes', other: 'Something else' };
export const CLAIM_STATUS: Record<string, string> = { open: 'Waiting for a decision', reprinting: 'Reprinting', reprint_shipped: 'Reprint shipped', refund_pending: 'Refund on its way', resolved: 'Resolved', declined: 'Closed without a change' };
export const PROOF_STATE: Record<string, string> = { sent: 'Waiting for your approval', approved: 'Approved', changes: 'You asked for changes', replaced: 'Replaced by a newer proof' };
export const DOMAIN_DNS: Record<string, string> = { none: '', pending: 'Waiting for your DNS records', verified: 'Records found', failed: 'Not found yet: check the records below' };
export const INVESTMENT_STATUS: Record<string, string> = { draft: 'Draft', sent: 'Waiting for the signature', signed: 'Signed, waiting for the money', active: 'Active', ended: 'Ended', void: 'Void' };
export const SIGN_CLOSED: Record<string, string> = {
  signed: 'This proof is approved and signed. Thank you.', declined: 'You asked for changes to this proof. We will send a new one.',
  expired: 'This link has expired. Open your order page to get a new one.', void: 'This link was replaced by a newer one. Open your order page or the latest email from us.'
};
export const ORDER_STEPS: Array<[string, string]> = [['paid', 'Paid'], ['in_production', 'In production'], ['shipped', 'Shipped'], ['delivered', 'Delivered']];
