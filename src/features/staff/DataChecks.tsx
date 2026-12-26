import '@almash/kit/data-checks/data-checks.css';
import { readIssues, type DataIssue } from '@almash/kit/data-checks';
import { DataCheckPopup } from '@almash/kit/data-checks/popup';
import { Act } from './Act';

// Data checks (REQ-029, kit data-checks): a warning is put off (Remind me later) or marked correct with the reason; a
// blocking one has to be fixed. The reminder emails the shop or the customer what to fix, once a day at most.
export type CheckSubject = 'shop' | 'order' | 'customer';
const subjectOf = (key: string): CheckSubject => (key.startsWith('shop_') ? 'shop' : key.startsWith('order_') ? 'order' : 'customer');

export function AnswerForms({ issue, subjectId }: { issue: DataIssue; subjectId: string }) {
  return (
    <div className="flex flex-wrap items-end gap-2">
      <Act action="data_check_answer" tone="plain" label="Remind me later" done="Put off for now." fields={{ key: issue.key, subject_id: subjectId, answer: 'later' }} />
      <Act action="data_check_answer" tone="plain" label="It is correct" done="Marked correct." fields={{ key: issue.key, subject_id: subjectId, answer: 'correct' }}>
        <label className="text-sm font-semibold">Why it is correct<input name="reason" required minLength={5} maxLength={300} className="block mt-1 h-11 border border-brand-grey-dark px-3 w-64 max-w-full" /></label>
      </Act>
    </div>
  );
}

export function RemindAct({ subject, id }: { subject: CheckSubject; id: string }) {
  return <Act action="data_check_remind" label={subject === 'shop' ? 'Email the shop' : 'Email the customer'} tone="plain" fields={{ id, subject }} done="Reminder sent." />;
}

/** An order and its customer both miss the same phone number: one card, the one that can write to the customer. */
const said = (key: string, all: Array<{ key: string }>) => key === "order_phone" && all.some((i) => i.key === "customer_phone");
/** The pop-up on an order's or a print shop's staff page. `ids` gives the record id for each subject the list covers. */
export function StaffDataChecks({ issues, who, ids, remind }: { issues: unknown; who: string; ids: Partial<Record<CheckSubject, string>>; remind?: { subject: CheckSubject; id: string } }) {
  const all = readIssues(issues), list = all.filter((i) => !said(i.key, all));
  if (!list.length) return null;
  const answers = Object.fromEntries(list.flatMap((i) => { const id = ids[subjectOf(i.key)]; return id ? [[i.key, <AnswerForms key={i.key} issue={i} subjectId={id} />]] : []; }));
  return <DataCheckPopup issues={list} who={who} answers={answers}>{remind ? <RemindAct {...remind} /> : null}</DataCheckPopup>;
}
