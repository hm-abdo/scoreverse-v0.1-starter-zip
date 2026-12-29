import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { AutomationEditor } from "@/components/automation-editor";
import { DeleteButton } from "@/components/form";
import { getDb } from "@/db";
import { automationRuns, automations, automationSecrets } from "@/db/schema";
import { graphSchema, STEP_TYPES, triggerOf } from "@/lib/automation";
import { deleteAutomation, renewAddress } from "@/server/actions/automations";
import { requireUser } from "@/server/auth";
import { needs } from "@/server/automation/steps";
import { FormDialog, Hidden } from "@/components/form";

export const metadata: Metadata = { title: "Automation" };

export default async function AutomationPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = await getDb();
  const [a] = await db.select().from(automations).where(and(eq(automations.id, id), eq(automations.userId, user.id)));
  const graph = graphSchema.safeParse(a?.graph);
  if (!a || !graph.success) notFound();
  const [runs, keys, h] = await Promise.all([
    db.select().from(automationRuns).where(eq(automationRuns.automationId, id)).orderBy(desc(automationRuns.createdAt)).limit(15),
    db.select({ name: automationSecrets.name }).from(automationSecrets).where(eq(automationSecrets.userId, user.id)).orderBy(asc(automationSecrets.name)),
    headers(),
  ]);
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost";
  const scheme = h.get("x-forwarded-proto")?.split(",")[0] ?? (/^(localhost|127\.|192\.168\.|10\.)/.test(host) ? "http" : "https");
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-soft"><Link className="link" href="/automations">Automations</Link></p>
        <div>
          {triggerOf(graph.data)?.type === "webhook" && <FormDialog button="New address" className="btn btn-quiet" title="Create a new address?" action={renewAddress} submit="Create new address"><Hidden values={{ id }} /><p className="text-sm text-soft">Do this if the address has become known to the wrong people. Every form that uses the old one must be changed.</p></FormDialog>}
          <DeleteButton action={deleteAutomation} values={{ id }} what={`"${a.name}"`} consequence="Its run history is deleted too. This cannot be undone." />
        </div>
      </div>
      <h1 className="sr-only">{a.name}</h1>
      <AutomationEditor id={id} name={a.name} graph={graph.data} enabled={a.enabled} dailyLimit={a.dailyLimit} address={`${scheme}://${host}/api/hooks/${a.token}`} secrets={keys.map((k) => k.name)}
        lacking={Object.fromEntries(STEP_TYPES.flatMap((t) => { const n = needs(t.id); return n ? [[t.id, n]] : []; }))}
        runs={runs.map((r) => ({ id: r.id, status: r.status, source: r.source, steps: r.steps, error: r.error, createdAt: r.createdAt.toISOString() }))} />
    </>
  );
}
