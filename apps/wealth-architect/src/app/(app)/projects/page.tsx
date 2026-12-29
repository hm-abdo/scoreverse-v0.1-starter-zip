import type { Metadata } from "next";
import Link from "next/link";
import { NewProject } from "@/components/project-dialog";
import { Empty, Meter, PageHeader, Panel, TableScroll, Tag } from "@/components/ui";
import { findPillar, PILLAR_COLORS, PILLARS, type PillarId } from "@/content";
import { PROJECT_STATUSES } from "@/db/schema";
import { today } from "@/lib/dates";
import { profit, totals } from "@/lib/finance";
import { date, money, percent } from "@/lib/format";
import { requireUser } from "@/server/auth";
import { getProjects, getSettings, getTasks, getTransactions } from "@/server/data";

export const metadata: Metadata = { title: "Projects" };

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const { q = "", status = "", pillar = "" } = await searchParams;
  const [all, tasks, tx, settings] = await Promise.all([getProjects(user.id), getTasks(user.id), getTransactions(user.id), getSettings(user.id)]);
  const shown = all.filter((p) => (!status || p.status === status) && (!pillar || p.pillar === pillar) && (!q || `${p.title} ${p.objective} ${p.notes}`.toLowerCase().includes(q.toLowerCase())));
  const now = today();
  return (
    <>
      <PageHeader title="Project lab" intro="Every project has an objective, a status and a result. Profit is calculated from the entries you link to it in Finances."><NewProject /></PageHeader>
      {all.length === 0 ? (
        <Empty action={<div className="flex flex-wrap gap-2">{PILLARS.map((p) => <Link key={p.id} className="btn" href={`/learn/${p.id}`}>{p.short} project ideas</Link>)}</div>}>No projects yet. Create one, or start from the practical projects of a pillar.</Empty>
      ) : (
        <>
          <form className="mb-5 flex flex-wrap items-end gap-3">
            <label className="min-w-48 flex-1 text-sm font-medium">Search<input className="field mt-1.5" type="search" name="q" defaultValue={q} /></label>
            <label className="text-sm font-medium">Status<select className="field mt-1.5 capitalize" name="status" defaultValue={status}><option value="">All</option>{PROJECT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
            <label className="text-sm font-medium">Pillar<select className="field mt-1.5" name="pillar" defaultValue={pillar}><option value="">All</option>{PILLARS.map((p) => <option key={p.id} value={p.id}>{p.short}</option>)}</select></label>
            <button className="btn">Filter</button>
          </form>
          <Panel>
            {shown.length === 0 ? <Empty action={<Link className="btn" href="/projects">Show all projects</Link>}>No project matches these filters.</Empty> : (
              <TableScroll>
                <table className="table min-w-[44rem]">
                  <thead><tr><th>Project</th><th>Status</th><th className="w-40">Tasks</th><th>Deadline</th><th className="num">Hours</th><th className="num">Profit</th></tr></thead>
                  <tbody>
                    {shown.map((p) => {
                      const own = tasks.filter((t) => t.projectId === p.id);
                      const done = own.filter((t) => t.doneOn).length;
                      const linked = tx.filter((t) => t.projectId === p.id);
                      const late = p.deadline && p.deadline < now && ["planned", "active", "paused"].includes(p.status);
                      return (
                        <tr key={p.id}>
                          <td><Link className="link font-medium" href={`/projects/${p.id}`}>{p.title}</Link><div className="mt-1.5"><Tag color={PILLAR_COLORS[p.pillar as PillarId]}>{findPillar(p.pillar)?.short}</Tag></div></td>
                          <td className="capitalize">{p.status}</td>
                          <td>{own.length ? <><Meter value={done / own.length} label={`Tasks of ${p.title}`} /><span className="mt-1 block text-xs text-soft">{done} of {own.length} ({percent(done / own.length)})</span></> : <span className="text-soft">No tasks</span>}</td>
                          <td className={late ? "text-bad" : ""}>{p.deadline ? `${late ? "Overdue, " : ""}${date(p.deadline)}` : <span className="text-soft">None</span>}</td>
                          <td className="num">{p.hours}</td>
                          <td className="num">{linked.length ? money(profit(totals(linked)), settings.currency) : <span className="text-soft">No entries</span>}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </TableScroll>
            )}
          </Panel>
        </>
      )}
    </>
  );
}
