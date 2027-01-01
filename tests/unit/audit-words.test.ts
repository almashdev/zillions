import { expect, test } from 'vitest';
import { auditWho, auditWords } from '@/features/staff/audit-words';

test('the audit log speaks plain words and never shows a code or a bare id', () => {
  const says = (a: string, s: string | null) => { const w = auditWords(a, s); return [w.what, w.on].filter(Boolean).join(' | '); };
  expect(says('staff_do', 'quote_send')).toBe('Quote sent');
  expect(says('staff_do', 'lead_call_log')).toBe('Lead call noted');
  expect(says('staff_do', 'todo_act')).toBe('To do changed');
  expect(says('sign_in', 'sso')).toBe('Signed in | Almash hub');
  expect(says('hub:lead.assign', '45200d21-c3a0-4e55-9fdc-2db81f16d420')).toBe('Lead assigned, from the hub');
  expect(says('print_shop.save', '44bd6adf-82bd-44c0-9bb6-bafc839ecef0')).toBe('Print shop saved');
  expect(says('rewards.adjust', 'someone@example.test')).toBe('Rewards adjusted | someone@example.test');
  expect(says('notify_save', 'c77b19d6e2179ddd754c5dc5683d48f49a7369a471ad3dbda44db1d7bd10047e')).toBe('Alert choices saved');
  expect(says('order.payment', 'ed17302b-13e1-4e8b-b0b5-a5435109a975')).toBe('Order payment');
});

test('who did it is a name or a plain word, never an id', () => {
  expect(['Mina Lee', 'tick', 'customer', 'investor:ed17302b-13e1-4e8b-b0b5-a5435109a975', 'shop:ed17302b-13e1-4e8b-b0b5-a5435109a975', 'ed17302b-13e1-4e8b-b0b5-a5435109a975'].map(auditWho))
    .toEqual(['Mina Lee', 'The system', 'Customer', 'Former investor', 'Former print shop', 'No longer here']);
});
