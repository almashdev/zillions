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
  onUploaded: (file: File, url: string) => Promise<void>;
  onRemove: (url: string) => void;
}

export function DesignUploader({ side, files, onUploaded, onRemove }: DesignUploaderProps) {
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);

  const onDrop = useCallback(
    async (acceptedFiles: File[]) => {
      const file = acceptedFiles[0];
      if (!file) return;

      if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
        pill.error(`File too large. Max ${MAX_FILE_SIZE_MB}MB.`);
        return;
      }

      setUploading(true);
      setProgress(10);

      try {
        const formData = new FormData();
        formData.append("file", file);

        setProgress(30);

        const res = await fetch("/api/upload", {
          method: "POST",
          body: formData,
        });

        setProgress(80);

        if (!res.ok) {
          const error = await res.json();
          throw new Error(error.message ?? "Upload failed");
        }

        const { url } = await res.json();
        setProgress(100);
        await onUploaded(file, url);
        pill.ok("Design uploaded!");
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Upload failed";
        pill.error(msg);
      } finally {
        setUploading(false);
        setProgress(0);
      }
    },
    [onUploaded]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: ACCEPTED_TYPES,
    maxFiles: 1,
    disabled: uploading,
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
        } ${uploading ? "opacity-50 cursor-not-allowed" : ""}`}
      >
        <input {...getInputProps({ "aria-label": "Upload your design" })} />
        {files.length === 0 && <Upload className="w-8 h-8 mx-auto mb-3 text-brand-black/60" aria-hidden />}
        <p className="font-subheading text-sm font-semibold uppercase tracking-wide text-brand-black/70">
          {uploading ? "Uploading..." : isDragActive ? "Drop it here" : files.length ? "Add another file" : "Upload Your Design"}
        </p>
        <p className="font-body text-xs text-brand-black/60 mt-1">
          .ai .eps .pdf .png .svg .jpg .jpeg .psd, max {MAX_FILE_SIZE_MB}MB
        </p>

        {uploading && progress > 0 && (
          <div className="mt-3 h-1 bg-brand-grey-dark rounded-full overflow-hidden">
            <div className="h-full bg-brand-red transition-all duration-300" style={{ width: `${progress}%` }} />
          </div>
        )}
      </div>
    </div>
  );
}
