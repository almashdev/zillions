"use client";

import { useCallback, useState } from "react";
import { useDropzone } from "react-dropzone";
import { Upload, X, Check } from "lucide-react";
import toast from "react-hot-toast";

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
  onUploaded: (url: string) => void;
  tenantId: string;
}

export function DesignUploader({ onUploaded, tenantId }: DesignUploaderProps) {
  const [uploading, setUploading] = useState(false);
  const [uploadedName, setUploadedName] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);

  const onDrop = useCallback(
    async (acceptedFiles: File[]) => {
      const file = acceptedFiles[0];
      if (!file) return;

      if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
        toast.error(`File too large. Max ${MAX_FILE_SIZE_MB}MB.`);
        return;
      }

      setUploading(true);
      setProgress(10);

      try {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("tenantId", tenantId);

        setProgress(30);

        const res = await fetch("/api/upload", {
          method: "POST",
          body: formData,
        });

        setProgress(80);

        if (!res.ok) {
          const error = await res.json();
          throw new Error(error.error ?? "Upload failed");
        }

        const { url } = await res.json();
        setProgress(100);
        setUploadedName(file.name);
        onUploaded(url);
        toast.success("Design uploaded!");
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Upload failed";
        toast.error(msg);
      } finally {
        setUploading(false);
        setProgress(0);
      }
    },
    [onUploaded, tenantId]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: ACCEPTED_TYPES,
    maxFiles: 1,
    disabled: uploading,
  });

  const clearUpload = () => {
    setUploadedName(null);
  };

  return (
    <div>
      <p className="font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-2">
        Your Design
      </p>

      {uploadedName ? (
        <div className="flex items-center gap-3 p-3 bg-brand-grey border border-brand-grey-dark">
          <Check className="w-4 h-4 text-green-600 flex-shrink-0" />
          <span className="font-body text-sm text-brand-black truncate flex-1">
            {uploadedName}
          </span>
          <button
            onClick={clearUpload}
            className="p-0.5 hover:text-brand-red transition-colors"
            aria-label="Remove design"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div
          {...getRootProps()}
          className={`border-2 border-dashed p-6 text-center cursor-pointer transition-colors ${
            isDragActive
              ? "border-brand-red bg-brand-red/5"
              : "border-brand-grey-dark hover:border-brand-red"
          } ${uploading ? "opacity-50 cursor-not-allowed" : ""}`}
        >
          <input {...getInputProps()} />
          <Upload className="w-8 h-8 mx-auto mb-3 text-brand-black/30" />
          <p className="font-subheading text-sm font-semibold uppercase tracking-wide text-brand-black/60">
            {uploading ? "Uploading..." : isDragActive ? "Drop it here" : "Upload Your Design"}
          </p>
          <p className="font-body text-xs text-brand-black/40 mt-1">
            .ai .eps .pdf .png .svg .jpg .jpeg .psd — max {MAX_FILE_SIZE_MB}MB
          </p>

          {uploading && progress > 0 && (
            <div className="mt-3 h-1 bg-brand-grey-dark rounded-full overflow-hidden">
              <div
                className="h-full bg-brand-red transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
