'use client';

import { useRef, useState } from "react";
import { MultiPhoto } from "@almash/kit/uploads/picker";
import { useUploads } from "@almash/kit/uploads";
import { shotGroup, uploads } from "@/features/uploads/queue";

const MB = 15;
const words = (a: string[]) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`);

/** All missing photos of a job from one pick: they fill the list in its order. */
export function QcMany({ jobId, missing }: { jobId: string; missing: Array<{ code: string; label: string }> }) {
  useUploads(uploads);
  const roll = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState("");
  const open = missing.filter((s) => !uploads.group(shotGroup(jobId, s.code)).length);
  if (missing.length < 2) return null;
  function add(input: HTMLInputElement) {
    const files = [...(input.files ?? [])]; input.value = "";
    let signedOut = false;
    files.slice(0, open.length).forEach((f, i) => {
      const shot = open[i]!.code;
      if (uploads.add({ group: shotGroup(jobId, shot), file: f, name: f.name, sender: "qc", args: { id: jobId, shot }, limit: { accept: "image/*", bytes: MB * 1024 * 1024 }, alone: true }) === null) signedOut = true;
    });
    setNote(signedOut ? uploads.words.signIn : files.length > open.length ? `${files.length - open.length} not added: the list needs ${open.length}.` : "");
  }
  return (
    <div className="akup font-body text-sm mb-4">
      <p className="akup-hint" id="qc-many">Choose them all at once, in this order: {words(missing.map((s) => s.label))}. You can carry on while they send.</p>
      <div className="akup-actions"><button type="button" className="akup-btn" aria-describedby="qc-many" disabled={!open.length} onClick={() => roll.current?.click()}>Add the missing photos</button></div>
      <input ref={roll} type="file" multiple accept="image/*" hidden tabIndex={-1} aria-hidden="true" data-testid="qc-many-input" onChange={(e) => add(e.currentTarget)} />
      <p className="akup-note" role="status">{note}</p>
    </div>
  );
}

/** One named photo: from the camera roll or the camera. A new one takes the place of the old one. */
export function QcShot({ jobId, shot, label, has }: { jobId: string; shot: string; label: string; has: boolean }) {
  return <div className="mt-2 font-body text-sm"><MultiPhoto box={uploads} group={shotGroup(jobId, shot)} sender="qc" args={{ id: jobId, shot }} alone max={1} maxMb={MB}
    label={<span className="sr-only">Photo: {label}</span>} chooseLabel={has ? "Replace photo" : "Add photo"} testId={`qc-${shot}`} /></div>;
}
