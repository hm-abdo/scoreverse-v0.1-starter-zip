import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { FileUpload } from "@/components/file-upload";
import { ActionForm, Area, DeleteButton, Hidden, Input, Select, Submit } from "@/components/form";
import { AddTask, TaskList } from "@/components/tasks";
import { TransactionDialog, TransactionTable } from "@/components/transactions";
import { Figure, Figures, Meter, PageHeader, Panel } from "@/components/ui";
import { PILLARS } from "@/content";
import { getDb } from "@/db";
import { PROJECT_STATUSES, projectFiles } from "@/db/schema";
import { today } from "@/lib/dates";
import { profit, totals } from "@/lib/finance";
import { bytes, money, percent } from "@/lib/format";
import { deleteFile, deleteProject, updateProject } from "@/server/actions/projects";
import { requireUser } from "@/server/auth";
import { getProjects, getSettings, getTasks, getTransactions, getVentures } from "@/server/data";

export const metadata: Metadata = { title: "Project" };

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const [projects, allTasks, allTx, settings, ventures] = await Promise.all([getProjects(user.id), getTasks(user.id), getTransactions(user.id), getSettings(user.id), getVentures(user.id)]);
  const project = projects.find((p) => p.id === id);
  if (!project) notFound();
  const files = await (await getDb()).select({ id: projectFiles.id, name: projectFiles.name, size: projectFiles.size }).from(projectFiles).where(and(eq(projectFiles.projectId, id), eq(projectFiles.userId, user.id))).orderBy(desc(projectFiles.createdAt));
  const tasks = allTasks.filter((t) => t.projectId === id);
  const done = tasks.filter((t) => t.doneOn).length;
  const tx = allTx.filter((t) => t.projectId === id);
  const t = totals(tx);
  const result = profit(t);
  const cur = settings.currency;
  return (
    <>
      <p className="mb-3 text-sm text-soft"><Link className="link" href="/projects">Project lab</Link></p>
      <PageHeader title={project.title} intro={project.objective}>
        <DeleteButton action={deleteProject} values={{ id }} what={`"${project.title}"`} consequence="Its tasks and files are deleted too. Linked financial entries are kept. This cannot be undone." label="Delete project" className="btn" />
      </PageHeader>
      <Figures className="mb-6">
        <Figure label="Tasks completed" value={tasks.length ? percent(done / tasks.length) : "No tasks"} source={`${done} of ${tasks.length}`} />
        <Figure label="Income" value={money(t.business_income, cur)} source="From linked entries" />
        <Figure label="Profit" value={money(result, cur)} tone={tx.length ? (result >= 0 ? "good" : "bad") : undefined} source={`Costs ${money(t.business_expense, cur)}`} />
        <Figure label="Profit per hour" value={project.hours > 0 && tx.length ? money(result / project.hours, cur) : "Not available"} source={project.hours > 0 ? `${project.hours} hours, entered by you` : "Enter your hours to see it"} />
      </Figures>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_25rem]">
        <Panel title="Workspace">
          <ActionForm action={updateProject}>
            <Hidden values={{ id }} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Title" name="title" required defaultValue={project.title} className="sm:col-span-2" />
              <Select label="Status" name="status" defaultValue={project.status} options={PROJECT_STATUSES.map((s) => ({ value: s, label: s[0]!.toUpperCase() + s.slice(1) }))} />
              <Select label="Pillar" name="pillar" defaultValue={project.pillar} options={PILLARS.map((p) => ({ value: p.id, label: p.name }))} />
              <Input label="Deadline" name="deadline" type="date" defaultValue={project.deadline ?? ""} />
              <Input label="Hours worked" name="hours" type="number" min={0} required defaultValue={project.hours} />
            </div>
            <Area label="Objective" name="objective" required defaultValue={project.objective} />
            <Area label="Notes" name="notes" rows={8} defaultValue={project.notes} />
            <Area label="Results" name="results" rows={5} defaultValue={project.results} hint="What happened, in figures where possible. What would you do differently?" />
            <Submit>Save project</Submit>
          </ActionForm>
        </Panel>
        <div className="space-y-5">
          <Panel title="Tasks">
            {tasks.length > 0 && <Meter value={done / tasks.length} label="Tasks completed" />}
            <TaskList tasks={tasks} today={today()} />
            <AddTask label="New task" hidden={{ projectId: id }} />
          </Panel>
          <Panel title="Files">
            {files.length > 0 && (
              <ul className="divide-y divide-line/60 text-sm">
                {files.map((f) => <li key={f.id} className="flex items-center justify-between gap-2 py-1.5"><a className="link min-w-0 truncate" href={`/api/files/${f.id}`} download>{f.name}</a><span className="flex shrink-0 items-center text-xs text-soft">{bytes(f.size)}<DeleteButton action={deleteFile} values={{ id: f.id }} what={`"${f.name}"`} /></span></li>)}
              </ul>
            )}
            <FileUpload projectId={id} />
          </Panel>
        </div>
      </div>
      <Panel title="Income and costs" className="mt-5" action={<TransactionDialog links={{ projects, ventures }} defaults={{ projectId: id }} />}>
        {tx.length ? <TransactionTable rows={tx} currency={cur} links={{ projects, ventures }} /> : <p className="text-sm text-soft">No linked entries. Add income or costs to see whether the project pays.</p>}
      </Panel>
    </>
  );
}
