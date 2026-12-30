import Link from "next/link";
import { Decade, PillarElevation } from "@/components/decade";
import { GoalDialog, GoalList } from "@/components/goals";
import { LogStudy } from "@/components/study";
import { AddTask, TaskList } from "@/components/tasks";
import { Notice, Empty, Figure, Figures, PageHeader, Panel } from "@/components/ui";
import { PILLARS } from "@/content";
import { currentPhase } from "@/content/roadmap";
import { addDays, today } from "@/lib/dates";
import { profit, totals } from "@/lib/finance";
import { date, hours, money, month as fmtMonth, percent } from "@/lib/format";
import { overallProgress, pillarStats, suggestNext } from "@/lib/learning";
import { requireUser } from "@/server/auth";
import { getBalance, getGoals, getLearning, getMarket, getProjects, getSettings, getTasks, getTransactions, getWaiting } from "@/server/data";

export default async function Dashboard() {
  const user = await requireUser();
  const now = today();
  const month = now.slice(0, 7);
  const [settings, learning, projects, tasks, tx, bal, goals, bvc, crypto] = await Promise.all([
    getSettings(user.id), getLearning(user.id), getProjects(user.id), getTasks(user.id), getTransactions(user.id, `${month}-01`), getBalance(user.id), getGoals(user.id), getMarket(user.id, "bvc"), getMarket(user.id, "crypto"),
  ]);
  const waiting = await getWaiting(user.id);
  const stats = PILLARS.map((p) => pillarStats(p, learning.done, learning.best));
  const overall = overallProgress(learning.done, learning.best);
  const next = suggestNext(settings.allocation, learning.recent, learning.done, learning.best);
  const t = totals(tx.filter((x) => x.date.startsWith(month)));
  const phase = currentPhase(now);
  const monthMinutes = learning.study.filter((s) => s.date.startsWith(month)).reduce((a, b) => a + b.minutes, 0);
  const mastery = stats.reduce((sum, s) => sum + s.mastery * (settings.allocation[s.pillar.id] ?? 0), 0) / 100;
  const cur = settings.currency;

  const names = new Map(projects.map((p) => [p.id, p.title]));
  const objectives = tasks.filter((x) => x.objectiveMonth?.startsWith(month));
  const deadlines = projects.filter((p) => p.deadline && ["planned", "active"].includes(p.status) && p.deadline <= addDays(now, 60)).sort((a, b) => a.deadline!.localeCompare(b.deadline!));
  const open = tasks.filter((x) => !x.objectiveMonth && !x.doneOn).map((x) => ({ ...x, project: x.projectId ? names.get(x.projectId) : null }));
  const simulated = [["bvc", bvc, "MAD"], ["crypto", crypto, "USD"]] as const;

  return (
    <>
      <PageHeader title={`Phase ${["foundation", "creation", "scaling", "consolidation"].indexOf(phase.id) + 1}: ${phase.name}`} intro={phase.focus}>
        <LogStudy />
        {next && <Link className="btn btn-main" href={"lesson" in next ? `/learn/lesson/${next.lesson.lesson.id}` : `/learn/quiz/${next.quiz.id}`}>{learning.done.size ? "Continue learning" : "Start learning"}</Link>}
      </PageHeader>

      {waiting > 0 && <div className="mb-6"><Notice title={`The agent is waiting for ${waiting === 1 ? "a decision" : `${waiting} decisions`}`}><Link className="link" href="/agent">Read and decide</Link></Notice></div>}
      <Decade day={now} />

      <div className="mt-8 grid gap-5 xl:grid-cols-[1.35fr_1fr]">
        <Panel title="Your five pillars"><PillarElevation stats={stats} allocation={settings.allocation} overall={overall} /></Panel>
        <div className="flex flex-col gap-5">
          <Panel title="Next step">
            {next ? (
              <>
                <p className="text-lg font-semibold"><Link className="link" href={"lesson" in next ? `/learn/lesson/${next.lesson.lesson.id}` : `/learn/quiz/${next.quiz.id}`}>{"lesson" in next ? next.lesson.lesson.title : `Quiz: ${next.quiz.title}`}</Link></p>
                <p className="mt-2 text-sm text-soft">{next.reason}</p>
              </>
            ) : <p className="text-sm text-soft">You have completed the whole curriculum. Put it to work in the project lab.</p>}
          </Panel>
          <Panel title={`Objectives for ${fmtMonth(month, "long")}`} className="flex-1">
            {objectives.length ? <TaskList tasks={objectives} today={now} /> : <p className="text-sm text-soft">Choose up to three results that would make this month a success.</p>}
            <AddTask hidden={{ objectiveMonth: month }} label="New objective" withDate={false} />
          </Panel>
        </div>
      </div>

      <h2 className="mt-8 mb-3 text-lg font-semibold">This month</h2>
      <Figures>
        <Figure label="Study time" href="/performance" value={hours(monthMinutes)} source={`${hours(learning.totalMinutes)} in total, logged by you`} />
        <Figure label="Skills mastery" href="/learn" value={percent(mastery)} source="Lessons and quizzes, weighted by your plan" />
        <Figure label="Projects completed" href="/projects" value={projects.filter((p) => p.status === "completed").length} source={`${projects.filter((p) => p.status === "active").length} active`} />
        <Figure label="Business income" href="/finance" value={money(t.business_income, cur)} source={`Profit ${money(profit(t), cur)}, from your entries`} />
      </Figures>
      <Figures className="mt-3">
        <Figure label="Net worth" href="/finance?view=balance" value={bal.items.length ? money(bal.netWorth, cur) : "Not recorded"} source="Real, entered by you" />
        <Figure label="Invested assets" href="/finance?view=balance" value={bal.items.length ? money(bal.invested, cur) : "Not recorded"} source="Real, entered by you" />
        {simulated.map(([id, market, currency]) => {
          const value = market.valued.reduce((a, v) => a + v.value, 0);
          return <Figure key={id} simulated href={`/invest/${id}?view=portfolio`} label={id === "bvc" ? "Practice portfolio, Casablanca" : "Practice portfolio, crypto"} value={market.valued.length ? money(value, currency) : "None yet"} source="Simulated, not real money" />;
        })}
      </Figures>

      <div className="mt-8 grid gap-5 lg:grid-cols-2">
        <Panel title="Upcoming tasks" note={open.length > 8 ? `The first 8 of ${open.length} open tasks.` : undefined}>
          {open.length ? <TaskList tasks={open.slice(0, 8)} today={now} /> : <p className="text-sm text-soft">No open tasks.</p>}
          <AddTask label="New task" />
          {deadlines.length > 0 && (
            <div className="mt-5 border-t border-line pt-4">
              <h3 className="mb-2 text-sm font-medium">Project deadlines</h3>
              <ul className="space-y-1.5 text-sm">
                {deadlines.map((p) => <li key={p.id} className="flex justify-between gap-4"><Link className="link" href={`/projects/${p.id}`}>{p.title}</Link><span className={p.deadline! < now ? "text-bad" : "text-soft"}>{p.deadline! < now ? "Overdue, " : ""}{date(p.deadline!)}</span></li>)}
              </ul>
            </div>
          )}
        </Panel>
        <Panel title="Financial goals" action={<GoalDialog />}>
          {goals.length ? <GoalList goals={goals} currency={cur} /> : <Empty>Add a first goal, for example an emergency reserve.</Empty>}
        </Panel>
      </div>
    </>
  );
}
