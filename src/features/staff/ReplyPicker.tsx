"use client";

import { useState } from "react";
import { fillReply, type Reply } from "./leads";

/** The message box of a text, with the saved replies above it: choosing one fills the box, with the person's first name in it. */
export function ReplyPicker({ replies, name, number }: { replies: Reply[]; name: string | null; number?: string | null }) {
  const [body, setBody] = useState("");
  return (
    <>
      {replies.length > 0 && <label className="font-body text-sm basis-full">Saved reply<br />
        <select value="" onChange={(e) => { const r = replies.find((x) => x.id === e.target.value); if (r) setBody(fillReply(r.body, name, number)); }} className="h-11 w-full px-3 border border-brand-grey-dark bg-white"><option value="">Choose one to start from</option>{replies.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}</select></label>}
      <label className="font-body text-sm basis-full">Message (signed with your first name)<br />
        <textarea name="body" value={body} onChange={(e) => setBody(e.target.value)} className="h-28 w-full px-3 py-2 border border-brand-grey-dark font-body text-sm bg-white" maxLength={480} required /></label>
    </>
  );
}
