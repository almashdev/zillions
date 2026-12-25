import { Card } from "@/features/staff/kit";
import { QcMany, QcShot } from "./QcPhotos";
import type { Qc } from "@/server/fulfilment";
import { JOB_STATUS } from "./labels";

/** The quality check of a job: each photo with the step it comes before, a link to the photo once added, and (for the
 *  shop) an upload per photo. `photoHref` builds the link to a photo; `upload` is false on staff pages that only look. */
export function QcCard({ jobId, qc, photoHref, upload }: { jobId: string; qc: Qc; photoHref: (photoId: string) => string; upload: boolean }) {
  if (!qc.enabled) return null;
  return (
    <Card title="Quality check">
      <p className="font-body text-sm mb-3">Photos of every job keep reprints rare and settle questions fast. Add each one before the step it is for.</p>
      {upload && <QcMany jobId={jobId} missing={qc.shots.filter((s) => !s.photo_id).map((s) => ({ code: s.code, label: s.label }))} />}
      <ul className="flex flex-col gap-4">
        {qc.shots.map((s) => (
          <li key={s.code} className="border-t border-brand-grey-dark pt-3">
            <p className="font-body text-sm"><strong>{s.label.charAt(0).toUpperCase() + s.label.slice(1)}</strong>, before {(JOB_STATUS[s.before] ?? s.before).toLowerCase()}.{" "}
              {s.photo_id ? <a className="underline" href={photoHref(s.photo_id)} target="_blank" rel="noopener">See the photo</a> : <span className="text-brand-red">Not added yet.</span>}</p>
            {upload && (
              <QcShot jobId={jobId} shot={s.code} label={s.label} has={!!s.photo_id} />
            )}
          </li>
        ))}
      </ul>
      <p className="font-body text-sm mt-4">{qc.checked_at ? "Checks ticked when the job was printed." : `When you mark it printed, tick: ${qc.checks.map((c) => c.label).join("; ")}.`}</p>
    </Card>
  );
}
