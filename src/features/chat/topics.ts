// Live chat instant reply (REQ-103; kit chat). A damage, misprint or payment question reads a fixed answer
// at once, then a person replies. The damage line is the site's own policy (see the chat facts): a misprint or damage on our
// side is reprinted or refunded when reported within 14 days with a photo. No line states a price or a promise of a date.
import type { Escalation } from '@almash/kit/chat';

export const HOLD: Partial<Record<Escalation, string>> = {
  problem: 'If anyone is hurt, call 911 first. A misprint or damage on our side is reprinted or refunded when reported within 14 days with a photo. A team member will reply here shortly.',
  payment: 'We will check the payment on our side. A team member will reply here shortly.'
};
