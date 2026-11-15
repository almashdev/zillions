import { Card } from "@/features/staff/kit";
import { PostForm } from "@/features/forms/PostForm";
import type { Qc } from "@/server/fulfilment";
import { JOB_STATUS } from "./labels";

/** The quality check of a job: each photo with the step it comes before, a link to the photo once added, and (for the
 *  shop) an upload per photo. `photoHref` builds the link to a photo; `upload` is false on staff pages that only look. */
export function QcCard({ jobId, qc, photoHref, upload }: { jobId: string; qc: Qc; photoHref: (photoId: string) => string; upload: boolean }) {
  if (!qc.enabled) return null;
  return (
    <Card title="Quality check">
      <p className="font-body text-sm mb-3">Photos of every job keep reprints rare and settle questions fast. Add each one before the step it is for.</p>
      <ul className="flex flex-col gap-4">
        {qc.shots.map((s) => (
          <li key={s.code} className="border-t border-brand-grey-dark pt-3">
            <p className="font-body text-sm"><strong>{s.label.charAt(0).toUpperCase() + s.label.slice(1)}</strong>, before {(JOB_STATUS[s.before] ?? s.before).toLowerCase()}.{" "}
              {s.photo_id ? <a className="underline" href={photoHref(s.photo_id)} target="_blank" rel="noopener">See the photo</a> : <span className="text-brand-red">Not added yet.</span>}</p>
            {upload && (
              <div className="mt-2"><PostForm to="/api/shop/qc" label={s.photo_id ? "Replace photo" : "Add photo"} busyLabel="Uploading" need="photo" tone="plain" fields={{ id: jobId, shot: s.code }}>
                <label className="font-body text-sm">Photo (JPEG or PNG)<br /><input type="file" name="photo" accept="image/jpeg,image/png" capture="environment" className="mt-1 font-body text-sm" /></label>
              </PostForm></div>
            )}
          </li>
        ))}
      </ul>
      <p className="font-body text-sm mt-4">{qc.checked_at ? "Checks ticked when the job was printed." : `When you mark it printed, tick: ${qc.checks.map((c) => c.label).join("; ")}.`}</p>
    </Card>
  );
}
