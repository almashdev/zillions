import { expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { jobEvent } from '@/features/shop/labels';
import { guarded, type ShopJob } from '@/server/fulfilment';

const at = '2027-01-01T15:00:00Z';
const e = (kind: string, note: string | null = null) => ({ at, kind, actor: 'system', note });

it('a history line is plain words and never says the same thing twice', () => {
  expect(jobEvent(e('po_sent', 'Purchase order PO-1 sent to Blank Co'))).toBe('Purchase order PO-1 sent to Blank Co');
  expect(jobEvent(e('po_sent'))).toBe('Purchase order sent');
  expect(jobEvent(e('step:blanks_received', 'From blanks ordered'))).toBe('Blanks in: From blanks ordered');
  expect(jobEvent(e('issue:late'))).toBe('Late');
});

it('a shop never reads which provider the blanks come from, nor a problem finding them', () => {
  const j = { issue: 'provider_problem', issue_note: 'Blank Co is closed', events: [e('routed', 'To Lake Print with blanks from Blank Co'), e('po_sent', 'Purchase order PO-1 sent to Blank Co'),
    e('issue:provider_problem', 'Blank Co is closed'), e('issue_cleared', 'Moved to Blank Co 2'), e('step:printing', 'From blanks received')] } as unknown as ShopJob;
  const g = guarded(j);
  expect(JSON.stringify(g)).not.toContain('Blank Co');
  expect(g.events!.map(jobEvent)).toEqual(['Given to a shop', 'Purchase order sent', 'Printing: From blanks received']);
  expect(guarded({ ...j, issue: 'late', events: [e('issue:late', 'Two days'), e('issue_cleared', 'Caught up')] } as ShopJob).events!.map(jobEvent)).toEqual(['Late: Two days', 'Problem solved']);
});
