// Live chat instant reply (REQ-103; kit chat). A damage, misprint or payment question reads a fixed answer
// at once, then a person replies. No line states a price, a policy or a promise of a date.
import type { Escalation } from '@almash/kit/chat';

export const HOLD: Partial<Record<Escalation, string>> = {
  problem: 'If anyone is hurt, call 911 first. A team member will look at it with you and reply here shortly.',
  payment: 'We will check the payment on our side. A team member will reply here shortly.'
};
