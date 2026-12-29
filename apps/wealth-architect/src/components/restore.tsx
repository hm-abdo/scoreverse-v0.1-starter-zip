"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function Restore() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [state, setState] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function restore() {
    if (!file) return;
    setBusy(true); setState(null);
    try {
      const response = await fetch("/api/backup", { method: "POST", headers: { "Content-Type": "application/json" }, body: file });
      const body = (await response.json().catch(() => null)) as { message?: string; error?: string } | null;
      setState({ ok: response.ok, text: body?.message ?? body?.error ?? "The backup could not be restored. Nothing was changed." });
      if (response.ok) { setConfirmed(false); router.refresh(); }
    } catch { setState({ ok: false, text: "The server could not be reached. Reload the page to check your records, then try again." }); }
    finally { setBusy(false); }
  }
  return (
    <div className="space-y-4 border-t border-line pt-4">
      <label className="block text-sm font-medium">Restore from a backup file
        <input type="file" accept=".json,application/json" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setState(null); }} className="mt-1.5 block w-full text-sm text-soft file:mr-3 file:min-h-10 file:cursor-pointer file:rounded-[4px] file:border file:border-solid file:border-edge file:bg-transparent file:px-3.5 file:text-sm file:font-medium file:text-ink" />
      </label>
      {file && <label className="flex items-start gap-3 text-sm"><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-0.5 size-4 accent-emerald" />Replace all my current records with this file. I have downloaded a backup of what is here now.</label>}
      {file && <button type="button" className="btn" disabled={!confirmed || busy} onClick={() => void restore()}>{busy ? "Restoring…" : "Restore backup"}</button>}
      <p role="status" className={`text-sm ${state?.ok ? "text-good" : "text-bad"}`}>{state?.text}</p>
    </div>
  );
}
