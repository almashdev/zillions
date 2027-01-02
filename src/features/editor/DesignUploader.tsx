"use client";

import { useCallback, useState } from "react";
import { useDropzone } from "react-dropzone";
import { Upload, X, Check } from "lucide-react";
import { pill } from "@almash/kit/ui/pill";

const ACCEPTED_TYPES = {
  "image/png": [".png"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/svg+xml": [".svg"],
  "image/gif": [".gif"],
  "application/pdf": [".pdf"],
  "application/postscript": [".ai", ".eps"],
  "image/vnd.adobe.photoshop": [".psd"],
};

const MAX_FILE_SIZE_MB = 50;

interface DesignUploaderProps {
  /** The side the next file goes on. */
  side: string;
  /** The files already on that side. */
  files: Array<{ url: string; name: string }>;
  onUploaded: (file: File) => Promise<{ sent: Promise<void> }>;
  onRemove: (url: string) => void;
}

export function DesignUploader({ side, files, onUploaded, onRemove }: DesignUploaderProps) {
  const [going, setGoing] = useState(0);

  const onDrop = useCallback(
    async (acceptedFiles: File[]) => {
      const sent = async (file: File, done: Promise<void>) => {
        try { await done; pill.ok("Design uploaded!"); }
        catch (err) { if ((err as { refused?: boolean }).refused) pill.error(`${file.name}: ${(err as Error).message}`); else pill.error("The connection was lost. Your design is sent when you add it to the cart."); }
        finally { setGoing((n) => n - 1); }
      };
      // each goes on the garment in the order picked; the files go in the background and the cart waits for them, not the person
      for (const file of acceptedFiles) {
        if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) { pill.error(`${file.name} is too large. Max ${MAX_FILE_SIZE_MB}MB.`); continue; }
        setGoing((n) => n + 1);
        try { void sent(file, (await onUploaded(file)).sent); }
        catch { pill.error(`${file.name} could not be read. Try another file.`); setGoing((n) => n - 1); }
      }
    },
    [onUploaded]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: ACCEPTED_TYPES,
    onDropRejected: (no) => pill.error(`${no.map((r) => r.file.name).join(", ")}: this kind of file cannot be used.`),
  });

  return (
    <div>
      <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/60 mb-2">
        Your Design: {side}
      </p>

      {files.length > 0 && (
        <ul className="mb-2 flex flex-col gap-1.5">
          {files.map((f) => (
            <li key={f.url} className="flex items-center gap-3 border border-brand-grey-dark bg-brand-grey pl-3">
              <Check className="w-4 h-4 text-green-600 flex-shrink-0" aria-hidden />
              <span className="font-body text-sm text-brand-black truncate flex-1">{f.name}</span>
              <button type="button" onClick={() => onRemove(f.url)} className="grid h-11 w-11 flex-shrink-0 place-items-center hover:text-brand-red transition-colors" aria-label={`Remove ${f.name}`}>
                <X className="w-4 h-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div
        {...getRootProps()}
        className={`border-2 border-dashed text-center cursor-pointer transition-colors ${files.length ? "p-3" : "p-6"} ${
          isDragActive ? "border-brand-red bg-brand-red/5" : "border-brand-grey-dark hover:border-brand-red"
        }`}
      >
        <input {...getInputProps({ "aria-label": "Upload your design" })} />
        {files.length === 0 && <Upload className="w-8 h-8 mx-auto mb-3 text-brand-black/60" aria-hidden />}
        <p className="font-subheading text-sm font-semibold uppercase tracking-wide text-brand-black/70">
          {isDragActive ? "Drop it here" : files.length ? "Add another file" : "Upload Your Design"}
        </p>
        <p className="font-body text-xs text-brand-black/60 mt-1">
          .ai .eps .pdf .png .svg .jpg .jpeg .psd, max {MAX_FILE_SIZE_MB}MB
        </p>
      </div>
      {going > 0 && <p role="status" className="font-body text-xs text-brand-black/70 mt-2">Saving {going === 1 ? "your file" : `${going} files`}. You can carry on.</p>}
    </div>
  );
}
