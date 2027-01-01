import 'server-only';
import { aiChat } from '@almash/kit/ai';
import { runEtransferJudge, type JudgeItem } from '@almash/kit/payments/etransfer-judge';
import { aiSpend } from './ai-spend';
import { call } from './db';

/** e-Transfers the code could not place (REQ-136): the website's AI names an order, the database checks it, then Finance gets a To do. */
export async function matchEtransfers(): Promise<Record<string, number>> {
  const ai = await runEtransferJudge({
    due: () => call<JudgeItem[]>('bank_receipt_ai_due'),
    ask: (c) => aiChat(process.env, c, { timeoutMs: 30_000, purpose: 'etransfer', spend: aiSpend }),
    said: (p) => call<boolean>('bank_receipt_ai_said', p)
  });
  const t = await call<{ recorded: number; asked: number; waiting: number }>('bank_receipt_tick');
  return { ai_asked: ai.asked, ai_recorded: ai.recorded, recorded: t.recorded, to_people: t.asked };
}
