import 'server-only';
import { spendGuard } from '@almash/kit/ai/spend';
import type { AiSpend } from '@almash/kit/ai';
import { call } from './db';

// REQ-107: the kit's AI spend guard on this brand's database (migration 0081).
type Row = Parameters<AiSpend['record']>[0];
export const aiSpend: AiSpend = {
  stopped: spendGuard(() => call<{ stopped?: boolean }>('ai_spend')),
  record: (r: Row) => { void call('ai_served_add', r).catch(() => undefined); }
};
