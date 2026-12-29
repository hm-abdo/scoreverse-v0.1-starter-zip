import type { Metadata } from "next";
import Link from "next/link";
import { LogStudy } from "@/components/study";
import { Empty, Meter, PageHeader, Panel, TableScroll, Tag } from "@/components/ui";
import { LESSONS, PILLAR_COLORS, PILLARS } from "@/content";
import { hours, percent } from "@/lib/format";
import { pillarStats, weeklyPlan } from "@/lib/learning";
import { requireUser } from "@/server/auth";
import { getLearning, getSettings } from "@/server/data";

export const metadata: Metadata = { title: "Learning" };

export default async function LearnPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const { q = "", level = "", status = "" } = await searchParams;
  const [settings, learning] = await Promise.all([getSettings(user.id), getLearning(user.id)]);
  const totalRecent = Object.values(learning.recent).reduce((a, b) => a + b, 0);
  const filtering = Boolean(q || level || status);
  const found = LESSONS.filter(({ lesson, module }) =>
    (!q || `${lesson.title} ${module.title} ${lesson.body}`.toLowerCase().includes(q.toLowerCase())) && (!level || module.level === level) && (!status || learning.done.has(lesson.id) === (status === "done")));
  const plan = weeklyPlan(settings.allocation, settings.weeklyHours, learning.done);

  return (
    <>
      <PageHeader title="Learning centre" intro={`${LESSONS.length} lessons in five pillars. Each has a measurable objective and an exercise; each module ends with a quiz.`}>
        <LogStudy />
      </PageHeader>
      <form className="no-print mb-6 flex flex-wrap items-end gap-3" role="search">
        <label className="min-w-52 flex-1 text-sm font-medium">Find a lesson<input className="field mt-1.5" type="search" name="q" defaultValue={q} /></label>
        <label className="text-sm font-medium">Level<select className="field mt-1.5" name="level" defaultValue={level}><option value="">All levels</option><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select></label>
        <label className="text-sm font-medium">Status<select className="field mt-1.5" name="status" defaultValue={status}><option value="">All</option><option value="open">Not completed</option><option value="done">Completed</option></select></label>
        <button className="btn">Filter</button>
        {filtering && <Link href="/learn" className="btn btn-quiet">Clear</Link>}
      </form>

      {filtering ? (
        <Panel title={`${found.length} ${found.length === 1 ? "lesson" : "lessons"}`}>
          {found.length ? (
            <ul className="divide-y divide-line/60">
              {found.map(({ pillar, module, lesson }) => (
                <li key={lesson.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div><Link href={`/learn/lesson/${lesson.id}`} className="link font-medium">{lesson.title}</Link><p className="mt-0.5 text-sm text-soft">{module.title}, {lesson.minutes} min</p></div>
                  <span className="flex gap-2"><Tag color={PILLAR_COLORS[pillar.id]}>{pillar.short}</Tag><Tag>{learning.done.has(lesson.id) ? "Completed" : module.level}</Tag></span>
                </li>
              ))}
            </ul>
          ) : <Empty>No lesson matches. Try fewer words or another level.</Empty>}
        </Panel>
      ) : (
        <>
          <div className="space-y-3">
            {PILLARS.map((p) => {
              const s = pillarStats(p, learning.done, learning.best);
              return (
                <section key={p.id} className="grid items-center gap-x-8 gap-y-3 rounded-panel border border-line bg-panel p-4 sm:p-5 md:grid-cols-[1fr_17rem]">
                  <div>
                    <h2 className="text-lg font-semibold"><Link href={`/learn/${p.id}`} className="link">{p.name}</Link></h2>
                    <p className="mt-1 max-w-[65ch] text-sm text-soft">{p.objective}</p>
                  </div>
                  <div className="text-sm">
                    <div className="mb-2 flex justify-between"><span>{s.lessonsDone} of {s.lessonsTotal} lessons</span><span>Mastery {percent(s.mastery)}</span></div>
                    <Meter value={s.mastery} color={PILLAR_COLORS[p.id]} label={`${p.name} mastery`} />
                    <p className="mt-2 text-xs text-soft">Plan {settings.allocation[p.id] ?? 0}% of time{totalRecent > 0 && `, last four weeks ${percent((learning.recent[p.id] ?? 0) / totalRecent)}`}</p>
                  </div>
                </section>
              );
            })}
          </div>
          <Panel className="mt-6" title={`A week of ${settings.weeklyHours} hours`} note="Your hours split by your plan and filled with the next open lessons. This is learning time, not a suggestion for dividing money." action={<Link className="btn" href="/settings">Change plan</Link>}>
            <TableScroll>
              <table className="table">
                <thead><tr><th>Pillar</th><th className="num">Time</th><th>Work on</th></tr></thead>
                <tbody>
                  {plan.map((row) => (
                    <tr key={row.pillar.id}>
                      <td><Tag color={PILLAR_COLORS[row.pillar.id]}>{row.pillar.short}</Tag></td>
                      <td className="num">{hours(row.minutes)}</td>
                      <td>{row.lessons.length ? row.lessons.map(({ lesson }, i) => <span key={lesson.id}>{i > 0 && ", "}<Link className="link" href={`/learn/lesson/${lesson.id}`}>{lesson.title}</Link></span>) : <span className="text-soft">{row.minutes ? "All lessons completed. Use the time for a project." : "No time planned."}</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
          </Panel>
        </>
      )}
    </>
  );
}
