import { typedMoney } from '@/lib/typed-money';
import 'server-only';
import { greetingForm } from '@almash/kit/greetings/model';
import type { Staff } from './session';
import { settingValue } from '@/features/staff/setting-fields';

// The staff door actions the site's forms and the native app may call, by name, with the door kind each one needs. The
// database decides what a role may do; this list only stops a name the door does not know. One list for both.
export type DoorKind = "staff_do" | "ops_do" | "admin_do";
export const ALLOWED: Record<string, DoorKind> = { order_note: "staff_do", order_payment: "staff_do", order_payment_fix: "staff_do", extra_payment_act: "staff_do", shop_charge_act: "staff_do", order_etransfer_declined: "staff_do", bank_receipt_settle: "staff_do", order_charge: "staff_do", order_status: "ops_do", lead_assign: "staff_do", lead_note: "staff_do", lead_email_add: "staff_do", lead_answer: "staff_do", record_email: "staff_do", lead_status: "staff_do", alert_read: "staff_do", alert_read_all: "staff_do", review_set: "staff_do", text_send: "staff_do", quote_send: "staff_do", quote_withdraw: "staff_do", setting_set: "admin_do", gsc_disconnect: "admin_do",
  fulfilment_act: "ops_do", step_fix: "ops_do", customer_merge: "staff_do", shop_payout_hold: "staff_do", print_shop_status: "admin_do", provider_save: "admin_do", store_set: "admin_do", shop_plan_price: "admin_do", claim_act: "staff_do", print_shop_ask: "admin_do", print_shop_first: "admin_do", shop_step_nudge: "ops_do", partner_pay: "staff_do", shop_statement_make: "staff_do",
  expense_add: "staff_do", expense_remove: "staff_do", expense_receipt_set: "staff_do", expense_repay: "staff_do", expense_repeat_act: "staff_do", invoice_act: "staff_do", statement_finalise: "admin_do", shop_referral_pay: "staff_do", channel_key_revoke: "staff_do", partner_feed_set: "staff_do",
  investment_add: "admin_do", investment_received: "staff_do", investor_return_pay: "staff_do", investment_close: "admin_do", ledger_entry: "staff_do", ledger_period: "staff_do", rewards_do: "admin_do", promo_save: "admin_do", greeting_save: "admin_do", product_news: "admin_do", gift_card: "staff_do", gift_card_back: "staff_do",
  listing_act: "staff_do", social_act: "staff_do", lead_merge: "staff_do", fee_evidence_act: "staff_do", data_check_remind: "staff_do", data_check_answer: "staff_do", chat_confirm: "staff_do", staff_access_do: "admin_do", terms_publish: "admin_do", company_document_save: "admin_do", payout_desk_do: "admin_do",
  todo_act: "staff_do", lead_call_log: "staff_do", lead_pass: "staff_do", lead_answering: "staff_do", phone_show: "staff_do", mail_customer: "staff_do", follow_ups_send: "staff_do", leads_bulk: "staff_do", orders_bulk: "ops_do", reply_do: "staff_do", customer_note: "staff_do", customer_remove: "staff_do",
  agreement_act: "admin_do", shop_fee_act: "admin_do", print_shop_document_act: "staff_do", prospect_act: "staff_do", meeting_act: "staff_do" };

/** What a change says: the database's own words when it has some (how many rows changed), else the form's. */
export const doneWords = (r: unknown, fallback: string): string => { const m = (r as { message?: unknown } | null)?.message; return typeof m === 'string' && m ? m : fallback; };
/** The answer only shows what would happen; nothing is saved yet, so the form stays as it was typed. */
export const onlyLook = (r: unknown): { look?: true } => ((r as { look?: unknown } | null)?.look === true ? { look: true } : {});

/** The form fields as the door reads them: the same small fixes the site's form action makes (one copy). */
export function prepareFields(name: string, p: Record<string, unknown>, staff: Staff): { ok: true; p: Record<string, unknown> } | { ok: false; message: string } {
  if (name === 'setting_set') {
    if (typeof p.base === 'string') {
      let base: unknown;
      try { base = JSON.parse(p.base); } catch { return { ok: false, message: 'That setting could not be read. Reload the page.' }; }
      const v = settingValue(String(p.key), base, p);
      return v.ok ? { ok: true, p: { key: p.key, value: v.value } } : v;
    }
    try { p.value = JSON.parse(String(p.value)); } catch { return { ok: false, message: 'The value is not valid JSON. Check the brackets and quotes.' }; }
  }
  // the database reads a number with a point
  for (const k of Object.keys(p)) if (/^(amount|price|tax|min_order|(debit|credit)_\d+|\w+_pct)$/.test(k) && typeof p[k] === 'string' && /^[$\d.,\s]+$/.test(p[k] as string)) p[k] = typedMoney(p[k]);
  if (name === 'lead_assign' && p.owner === 'me') p.owner = staff.id;
  if (name === 'greeting_save') {
    const form = new FormData();
    for (const [k, v] of Object.entries(p)) form.set(k, String(v));
    try { return { ok: true, p: greetingForm(form) }; } catch { return { ok: false, message: 'Fill in each number.' }; }
  }
  // a refund is typed in dollars; the rule in the database is in cents
  if (name === 'claim_act' && p.do === 'refund' && 'amount' in p) {
    const v = typedMoney(p.amount);
    if (!/^\d{1,6}(\.\d{1,2})?$/.test(v) || Number(v) <= 0) return { ok: false, message: 'Give the refund in dollars, like 49.95.' };
    p.amount_cents = String(Math.round(Number(v) * 100)); delete p.amount;
  }
  return { ok: true, p };
}

/** Actions that move or record money. In the app they also need the hub to answer and a second step within 15 minutes (kit moneyAllowed). */
export const MONEY_ACTIONS: ReadonlySet<string> = new Set(['order_payment', 'order_payment_fix', 'extra_payment_act', 'shop_charge_act', 'bank_receipt_settle', 'partner_pay', 'shop_referral_pay', 'investor_return_pay', 'investment_received', 'investment_close', 'payout_desk_do', 'statement_finalise', 'shop_statement_make', 'shop_payout_hold', 'ledger_entry', 'ledger_period', 'expense_add', 'expense_remove', 'expense_repay', 'expense_repeat_act', 'invoice_act', 'payout_file_import', 'gift_card', 'gift_card_back']);
