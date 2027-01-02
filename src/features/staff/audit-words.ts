// The audit log in plain words, for the site and the app: "staff_do" on "quote_send" reads "Quote sent".
const DONE: Record<string, string> = { save: 'saved', add: 'added', set: 'changed', send: 'sent', pay: 'paid', sign: 'signed', archive: 'archived', withdraw: 'withdrawn', merge: 'merged', assign: 'assigned', adjust: 'adjusted',
  remove: 'removed', revoke: 'revoked', publish: 'published', close: 'closed', end: 'ended', link: 'link made', import: 'imported', answer: 'answered', ask: 'asked', hold: 'hold changed', finalise: 'finalised', upload: 'uploaded', make: 'made', update: 'changed',
  act: 'changed', do: 'changed', watch: 'watched', unwatch: 'no longer watched', later: 'put off', call_log: 'call noted', connect: 'connected', disconnect: 'disconnected' };
const WHOLE: Record<string, string> = { 'phone.shown': 'Phone number shown', 'phone.called': 'Call pressed', phone_show: 'Phone number shown', 'mail.customer': 'Email passed on as a customer', mail_customer: 'Email passed on as a customer', 'follow_ups.sent': 'Follow-ups sent', follow_ups_send: 'Follow-ups sent', lead_pass: 'Lead passed on', lead_answering: 'Lead being answered', sign_in: 'Signed in', investor_sign_in: 'Investor signed in', reply_do: 'Conversation answered', todo_act: 'To do changed', 'todo.done': 'To do done', 'todo.later': 'To do put off', staff_agreement_sign: 'Staff agreement signed',
  notify_save: 'Alert choices saved', 'esign.signed': 'Document signed', heal_do: 'Self-healing used', sign_doc_new: 'Document to sign uploaded', sign_doc_save: 'Document to sign changed', sign_doc_send: 'Document sent to be signed', sign_doc_act: 'Document to sign followed up', sourcing_item_save: 'Item to compare prices for saved', sourcing_supplier_save: 'Supplier saved', sourcing_quote_save: 'Supplier price saved', sourcing_quote_confirm: 'Supplier price confirmed', sourcing_quote_aside: 'Supplier price set aside', print_shop_first: 'First choice of print shop changed', shop_step_nudge: 'Print shop reminded', leads_bulk: 'Several leads changed', chat_do: 'Live chat used', inbox: 'Inbox used', staff_access_do: 'Staff access changed', agents_do: 'AI staff changed', order_payment: 'Payment on an order', order_payment_fix: 'e-Transfer put right', extra_payment_act: 'Extra payment settled', shop_charge_act: 'Charge of a print shop closed', order_etransfer_declined: 'Customer told that an e-Transfer did not work', bank_receipt_settle: 'e-Transfer from the bank settled' };
/** A door's name says less than what it did. */
const DOOR = /^(staff|admin|ops|finance)_do$/;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-|^[0-9a-f]{40,}$/;
/** Who did it: a name from the database, or a plain word when nobody has that id any more. */
export const auditWho = (actor: string) => ({ tick: 'The system', system: 'The system', 'break-glass': 'Emergency sign-in' })[actor]
  ?? (/^[a-z]+:[0-9a-f]{8}-/.test(actor) ? `Former ${actor.split(':')[0] === 'shop' ? 'print shop' : actor.split(':')[0]}` : ID.test(actor) ? 'No longer here' : actor.charAt(0).toUpperCase() + actor.slice(1));
export function auditWords(action: string, subject: string | null): { what: string; on: string } {
  const door = DOOR.test(action) && !!subject, code = door ? subject! : action;
  const say = () => {
    const hub = code.startsWith('hub:'), parts = code.replace(/^hub:/, '').split(/[._]/), two = parts.slice(-2).join('_'), n = DONE[two] ? 2 : 1, end = DONE[parts.slice(-n).join('_')];
    const text = (end && parts.length > n ? [...parts.slice(0, -n), end] : parts).join(' ').replace(/\btodo\b/, 'to do').replace(/\bgsc\b/, 'Search Console');
    return text.charAt(0).toUpperCase() + text.slice(1) + (hub ? ', from the hub' : '');
  };
  const on = door || !subject || ID.test(subject) ? '' : /^[a-z][a-z_.]*$/.test(subject) ? subject.replace(/[._]/g, ' ') : subject;
  return { what: WHOLE[code] ?? say(), on: action === 'sign_in' && on === 'sso' ? 'Almash hub' : on };
}
