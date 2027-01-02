"use client";

import { useRef, useState } from "react";
import { fieldsWrong, token, type AgreementField } from "./agreements";

/** The text of an agreement with its fields as chips: a tap puts the field where the cursor is, and a chip says when its field is gone. */
export function AgreementText({ name, fields, value }: { name: string; fields: AgreementField[]; value: string }) {
  const [text, setText] = useState(value), box = useRef<HTMLTextAreaElement>(null);
  const { missing, unknown } = fieldsWrong(fields, text);
  const put = (n: string) => {
    const el = box.current, at = el?.selectionStart ?? text.length, end = el?.selectionEnd ?? at;
    setText(text.slice(0, at) + token(n) + text.slice(end));
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(at + token(n).length, at + token(n).length); });
  };
  return (
    <div className="basis-full flex flex-col gap-3">
      <fieldset className="font-body text-sm"><legend className="mb-1">Fields: each one must be in the text. Tap one to put it where the cursor is.</legend>
        <div className="flex flex-wrap gap-2">{fields.map((f) => { const gone = missing.includes(f); return (
          <button key={f.name} type="button" onClick={() => put(f.name)} className={`min-h-11 px-3 border text-left ${gone ? "border-brand-red text-brand-red" : "border-brand-grey-dark bg-white"}`}>{f.label}<span className="block text-xs">{token(f.name)}{gone ? ", missing" : ""}</span></button>); })}</div>
      </fieldset>
      <label className="font-body text-sm">Text<br /><textarea ref={box} name={name} required value={text} onChange={(e) => setText(e.target.value)} rows={22} spellCheck className="w-full p-3 border border-brand-grey-dark bg-white font-body text-base" /></label>
      <p className="font-body text-sm text-brand-black/70">A line that starts with # is the title, ## a heading, and a dash a point of a list. Leave an empty line between paragraphs.</p>
      {(missing.length > 0 || unknown.length > 0) && <p role="status" className="font-body text-sm text-brand-red">{missing.length > 0 && `Missing: ${missing.map((f) => token(f.name)).join(", ")}. `}{unknown.length > 0 && `No such field: ${unknown.map(token).join(", ")}.`}</p>}
    </div>
  );
}
