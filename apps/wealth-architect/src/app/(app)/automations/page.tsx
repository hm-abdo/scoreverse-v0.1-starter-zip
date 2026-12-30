import type { Metadata } from "next";
import Link from "next/link";
import { asc, desc, eq, sql } from "drizzle-orm";
import { RunStatus } from "@/components/automation-status";
import { ActionForm, DeleteButton, FormDialog, Hidden, Input, Submit } from "@/components/form";
import { Empty, PageHeader, Panel, TableScroll } from "@/components/ui";
import { AUTOMATION_TEMPLATES } from "@/content/automation-templates";
import { getDb } from "@/db";
import { automationRuns, automations, automationSecrets } from "@/db/schema";
import { describeSchedule, graphSchema, stepType, triggerOf } from "@/lib/automation";
import { createAutomation, deleteSecret, saveSecret } from "@/server/actions/automations";
import { requireUser } from "@/server/auth";
import { zone } from "@/server/automation/engine";

export const metadata: Metadata = { title: "Automations" };

export default async function AutomationsPage() {
  const user = await requireUser();
  const db = await getDb();
  const [rows, last, keys] = await Promise.all([
    db.select().from(automations).where(eq(automations.userId, user.id)).orderBy(desc(automations.createdAt)),
    db.selectDistinctOn([automationRuns.automationId], { automationId: automationRuns.automationId, status: automationRuns.status, at: automationRuns.createdAt }).from(automationRuns).where(eq(automationRuns.userId, user.id)).orderBy(automationRuns.automationId, sql`${automationRuns.createdAt} desc`),
    db.select({ id: automationSecrets.id, name: automationSecrets.name, host: automationSecrets.host }).from(automationSecrets).where(eq(automationSecrets.userId, user.id)).orderBy(asc(automationSecrets.name)),
  ]);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: zone(), day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <>
      <PageHeader title="Automations" intro="Connect steps once and let them run: when a form is sent, at set times, or when you press a button.">
        <ActionForm action={createAutomation} quiet className=""><Submit>New automation</Submit></ActionForm>
      </PageHeader>
      <Panel>
        {rows.length ? (
          <TableScroll><table className="table min-w-[40rem]"><thead><tr><th>Automation</th><th>Starts</th><th>State</th><th>Last run</th><th>Next run</th></tr></thead><tbody>
            {rows.map((a) => {
              const graph = graphSchema.safeParse(a.graph);
              const start = graph.success ? triggerOf(graph.data) : undefined;
              const run = last.find((r) => r.automationId === a.id);
              return <tr key={a.id}><td><Link className="link font-medium" href={`/automations/${a.id}`}>{a.name}</Link></td><td>{start ? (start.type === "schedule" ? describeSchedule(start.config) : stepType(start.type)!.name) : "No start"}</td><td className={a.enabled ? "font-medium text-good" : "text-soft"}>{a.enabled ? "On" : "Off"}</td><td>{run ? <><RunStatus status={run.status} /><span className="block text-xs text-soft">{time.format(run.at)}</span></> : <span className="text-soft">Never</span>}</td><td className="text-soft">{a.nextRunAt ? time.format(a.nextRunAt) : "Not scheduled"}</td></tr>;
            })}
          </tbody></table></TableScroll>
        ) : <Empty>Start with one of the examples below, or build your own from an empty page.</Empty>}
      </Panel>
      <h2 className="mt-9 mb-4 text-lg font-semibold">Start from an example</h2>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {AUTOMATION_TEMPLATES.map((t) => (
          <li key={t.id} className="flex flex-col rounded-panel border border-dashed border-edge bg-panel p-5">
            <h3 className="font-semibold">{t.name}</h3>
            <p className="mt-2 flex-1 text-sm text-soft">{t.description}</p>
            <p className="mt-3 mb-4 text-xs text-soft">{t.needs}</p>
            <ActionForm action={createAutomation} quiet className=""><Hidden values={{ template: t.id }} /><Submit className="btn">Use {t.name.toLowerCase()}</Submit></ActionForm>
          </li>
        ))}
      </ul>
      <Panel className="mt-9" title="Saved keys" note="Keys for other services. They are encrypted, never shown again, and only sent to the host you enter. Use one as {{secret.NAME}} in Call a web service." action={
        <FormDialog button="Add key" title="Save a key" action={saveSecret} submit="Save key">
          <Input label="Name" name="name" required maxLength={31} placeholder="CRM" autoComplete="off" hint="An existing key with this name is replaced." />
          <Input label="Host" name="host" required placeholder="api.example.com" autoComplete="off" />
          <Input label="Key" name="value" type="password" required autoComplete="off" />
        </FormDialog>}>
        {keys.length ? <ul className="divide-y divide-line/60 text-sm">{keys.map((k) => <li key={k.id} className="flex items-center justify-between gap-3 py-1.5"><span><strong className="font-medium">{k.name}</strong> <span className="text-soft">for {k.host}</span></span><DeleteButton action={deleteSecret} values={{ id: k.id }} what={k.name} consequence="Automations that use this key will fail." /></li>)}</ul> : <p className="text-sm text-soft">No keys saved.</p>}
      </Panel>
    </>
  );
}
