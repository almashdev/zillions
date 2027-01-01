/** An email a customer sent, as the staff door gives it (app.record_mail). */
export interface MailRow { id: string; from: string; subject: string; body: string; at: string; proven: boolean; lead_id: string | null }
export const MAIL_FROM_THEM = 'Emails from the customer';
/** The sender of an email can be faked: said beside one that is not proven. */
export const mailNote = (m: { proven: boolean; from: string }): string | null => m.proven ? null : `We could not prove that ${m.from} sent this. Change nothing because of it before you ask the customer.`;
