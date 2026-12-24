import 'server-only';
import type { Staff } from './session';

// The staff door actions the site's forms and the native app may call, by name, with the door kind each one needs. The
// database decides what a role may do; this list only stops a name the door does not know. One list for both.
export type DoorKind = "staff_do" | "ops_do" | "admin_do";
export const ALLOWED: Record<string, DoorKind> = { order_note: "staff_do", order_payment: "staff_do", order_status: "ops_do", lead_assign: "staff_do", lead_note: "staff_do", lead_status: "staff_do", alert_read: "staff_do", alert_read_all: "staff_do", review_set: "staff_do", text_send: "staff_do", quote_send: "staff_do", quote_withdraw: "staff_do", setting_set: "admin_do", gsc_disconnect: "admin_do",
  fulfilment_act: "ops_do", shop_payout_hold: "staff_do", print_shop_status: "admin_do", provider_save: "admin_do", store_set: "admin_do", claim_act: "staff_do", print_shop_ask: "admin_do", partner_pay: "staff_do", shop_statement_make: "staff_do",
  expense_add: "staff_do", expense_remove: "staff_do", statement_finalise: "admin_do", shop_referral_pay: "staff_do", channel_key_revoke: "staff_do", partner_feed_set: "staff_do",
  investment_add: "admin_do", investment_received: "staff_do", investor_return_pay: "staff_do", investment_close: "admin_do", ledger_entry: "staff_do", ledger_period: "staff_do", rewards_do: "admin_do",
  listing_act: "staff_do", social_act: "staff_do", lead_merge: "staff_do", fee_evidence_act: "staff_do", data_check_remind: "staff_do", data_check_answer: "staff_do", chat_confirm: "staff_do", staff_access_do: "admin_do", terms_publish: "admin_do", company_document_save: "admin_do", payout_desk_do: "admin_do" };

/** The form fields as the door reads them: the same small fixes the site's form action makes (one copy). */
export function prepareFields(name: string, p: Record<string, unknown>, staff: Staff): { ok: true; p: Record<string, unknown> } | { ok: false; message: string } {
  if (name === 'setting_set') {
    try { p.value = JSON.parse(String(p.value)); } catch { return { ok: false, message: 'The value is not valid JSON. Check the brackets and quotes.' }; }
  }
  if (name === 'lead_assign' && p.owner === 'me') p.owner = staff.id;
  return { ok: true, p };
}

/** Actions that move or record money. In the app they also need the hub to answer and a second step within 15 minutes (kit moneyAllowed). */
export const MONEY_ACTIONS: ReadonlySet<string> = new Set(['order_payment', 'partner_pay', 'shop_referral_pay', 'investor_return_pay', 'investment_received', 'investment_close', 'payout_desk_do', 'statement_finalise', 'shop_statement_make', 'shop_payout_hold', 'ledger_entry', 'ledger_period', 'expense_add', 'expense_remove', 'payout_file_import']);
