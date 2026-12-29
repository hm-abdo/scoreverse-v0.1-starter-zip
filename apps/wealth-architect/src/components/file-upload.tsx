"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { MAX_FILE_BYTES } from "@/lib/limits";

export function FileUpload({ projectId }: { projectId: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function upload(file: File) {
    setError("");
    if (file.size > MAX_FILE_BYTES) return setError("Files can be up to 10 MB.");
    setBusy(true);
    const form = new FormData();
    form.set("projectId", projectId);
    form.set("file", file);
    try {
      const response = await fetch("/api/files", { method: "POST", body: form });
      if (!response.ok) setError(((await response.json().catch(() => null)) as { error?: string } | null)?.error ?? "The file could not be uploaded. Try again.");
      else router.refresh();
    } catch { setError("The server could not be reached. Try again."); }
    finally { setBusy(false); if (input.current) input.current.value = ""; }
  }
  return (
    <div className="mt-4">
      <label className="text-sm font-medium">Upload a file
        <input ref={input} type="file" disabled={busy} className="mt-1.5 block w-full text-sm text-soft file:mr-3 file:min-h-10 file:cursor-pointer file:rounded-[4px] file:border file:border-solid file:border-edge file:bg-transparent file:px-3.5 file:text-sm file:font-medium file:text-ink" onChange={(e) => { const file = e.target.files?.[0]; if (file) void upload(file); }} />
      </label>
      <p role="status" className={`mt-1 text-xs ${error ? "text-bad" : "text-soft"}`}>{error || (busy ? "Uploading…" : "Up to 10 MB, stored in your database.")}</p>
    </div>
  );
}
