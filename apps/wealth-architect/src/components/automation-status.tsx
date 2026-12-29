import type { StepLog } from "@/lib/automation";
import { asText } from "@/lib/automation";

export type Run = { id: string; status: "queued" | "running" | "success" | "failed"; source: "manual" | "webhook" | "schedule"; steps: StepLog[]; error: string | null; createdAt: string | Date };
export const RUN_LABEL = { queued: "Waiting", running: "Running", success: "Successful", failed: "Failed" } as const;
export const SOURCE_LABEL = { manual: "Started by hand", webhook: "Web request", schedule: "Schedule" } as const;
const TONE = { queued: "text-soft", running: "text-warn", success: "text-good", failed: "text-bad" } as const;

export const RunStatus = ({ status }: { status: Run["status"] }) => <span className={`font-medium ${TONE[status]}`}>{RUN_LABEL[status]}</span>;

export function RunSteps({ run }: { run: Run }) {
  return (
    <div>
      {run.error && <p className="mb-3 text-sm text-bad [overflow-wrap:anywhere]">{run.error}</p>}
      <ol className="divide-y divide-line/60 text-sm">
        {run.steps.map((s, i) => (
          <li key={i} className="py-2">
            <details>
              <summary className="[overflow-wrap:anywhere]"><span className={s.status === "success" ? "text-good" : "text-bad"}>{s.status === "success" ? "Done" : "Failed"}</span> {s.name}{s.item !== undefined && <span className="text-soft">, item {s.item}</span>}{s.ms >= 100 && <span className="text-soft">, {(s.ms / 1000).toFixed(1)} s</span>}</summary>
              {s.missing && <p className="mt-2 text-xs text-warn">Empty, because there was no value: {s.missing.map((m) => `{{${m}}}`).join(", ")}</p>}
              <pre className="mt-2 max-h-56 overflow-auto rounded-[4px] bg-navy p-3 text-xs whitespace-pre-wrap [overflow-wrap:anywhere]">{s.error ?? asText(s.output)}</pre>
            </details>
          </li>
        ))}
      </ol>
      {!run.steps.length && <p className="text-sm text-soft">{run.status === "failed" ? "No step ran." : "Starting…"}</p>}
    </div>
  );
}
