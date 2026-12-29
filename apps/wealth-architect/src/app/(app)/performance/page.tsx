import type { Metadata } from "next";
import Link from "next/link";
import { Chart } from "@/components/chart";
import { DeleteButton } from "@/components/form";
import { Independence } from "@/components/independence";
import { LogStudy } from "@/components/study";
import { Empty, Figure, Figures, Meter, PageHeader, Panel, TableScroll, Tag } from "@/components/ui";
import { findPillar, PILLAR_COLORS, PILLARS, type PillarId } from "@/content";
import { addDays, addMonths, lastMonths, today, weekStart } from "@/lib/dates";
import { independenceTarget, profit, setAside, totals } from "@/lib/finance";
import { date, hours, money, percent, signedPercent } from "@/lib/format";
import { pillarStats } from "@/lib/learning";
import { deleteStudy } from "@/server/actions/learning";
import { requireUser } from "@/server/auth";
import { getBalance, getLearning, getMarket, getProjects, getSettings, getTransactions } from "@/server/data";

export const metadata: Metadata = { title: "Performance" };

export default async function PerformancePage() {
  const user = await requireUser();
  const now = today();
  const month = now.slice(0, 7);
  const months = lastMonths(month, 12);
  const [settings, learning, projects, tx, bal, bvc, crypto] = await Promise.all([getSettings(user.id), getLearning(user.id), getProjects(user.id), getTransactions(user.id, `${months[0]}-01`), getBalance(user.id), getMarket(user.id, "bvc"), getMarket(user.id, "crypto")]);
  const cur = settings.currency;
  const thisWeek = weekStart(now);
  const weeks = Array.from({ length: 12 }, (_, i) => addDays(thisWeek, (i - 11) * 7));
  const studyWeeks = weeks.map((w) => { const row: { x: string } & Record<string, string | number> = { x: w }; for (const p of PILLARS) row[p.id] = learning.study.filter((s) => s.pillar === p.id && weekStart(s.date) === w).reduce((a, b) => a + b.minutes, 0) / 60; return row; });
  const activeWeeks = new Set(learning.study.map((s) => weekStart(s.date)));
  // The current week counts once it has study time, but an unfinished week does not break the streak.
  let streak = activeWeeks.has(thisWeek) ? 1 : 0;
  for (let w = addDays(thisWeek, -7); activeWeeks.has(w); w = addDays(w, -7)) streak++;
  const four = weeks.slice(-5, -1);
  const average = learning.study.filter((s) => four.includes(weekStart(s.date))).reduce((a, b) => a + b.minutes, 0) / 4;

  const year = totals(tx.filter((t) => t.date.slice(0, 7) <= month));
  const byMonth = months.map((m) => { const t = totals(tx.filter((x) => x.date.startsWith(m))); return { x: m, income: t.business_income, profit: profit(t) }; });
  const lastThree = lastMonths(addMonths(month, -1), 3);
  const saving = setAside(totals(tx.filter((t) => lastThree.includes(t.date.slice(0, 7))))) / 3;
  const target = independenceTarget(settings.fiMonthlySpending, settings.withdrawalRate);
  const completed = projects.filter((p) => p.status === "completed");
  const practice = [...bvc.valued.map((v) => ({ ...v, market: "bvc" })), ...crypto.valued.map((v) => ({ ...v, market: "crypto" }))];

  return (
    <>
      <PageHeader title="Performance" intro="Are you doing the work, and is it paying?"><LogStudy /></PageHeader>
      <Figures className="mb-6">
        <Figure label="Weekly average" value={hours(average)} tone={learning.study.length ? (average >= settings.weeklyHours * 60 ? "good" : undefined) : undefined} source={`Last four full weeks. Plan: ${settings.weeklyHours} h`} />
        <Figure label="Consistency" value={`${streak} ${streak === 1 ? "week" : "weeks"}`} source="In a row with study time" />
        <Figure label="Projects completed" value={`${completed.length} of ${projects.length}`} source={`${completed.filter((p) => p.completedOn && p.deadline && p.completedOn <= p.deadline).length} finished by their deadline`} />
        <Figure label="Business profit, 12 months" value={money(profit(year), cur)} source={`Income ${money(year.business_income, cur)}`} />
      </Figures>
      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title="Study hours by week">
          {learning.study.length ? <Chart label="Study hours by week and pillar" data={studyWeeks} xFormat="date" unit={{ kind: "hours" }} stacked series={PILLARS.map((p) => ({ key: p.id, name: p.short, color: PILLAR_COLORS[p.id], type: "bar" as const }))} /> : <Empty>Complete a lesson or log study time to see your rhythm.</Empty>}
        </Panel>
        <Panel title="Skills">
          <ul className="space-y-4 text-sm">
            {PILLARS.map((p) => { const s = pillarStats(p, learning.done, learning.best); const total = Object.values(learning.recent).reduce((a, b) => a + b, 0); return <li key={p.id}><div className="mb-1.5 flex justify-between gap-3"><Link className="link" href={`/learn/${p.id}`}>{p.name}</Link><span>{percent(s.mastery)}</span></div><Meter value={s.mastery} color={PILLAR_COLORS[p.id]} label={p.name} /><p className="mt-1 text-xs text-soft">{s.lessonsDone} of {s.lessonsTotal} lessons. Study time plan {settings.allocation[p.id] ?? 0}%{total > 0 && `, last four weeks ${percent((learning.recent[p.id] ?? 0) / total)}`}</p></li>; })}
          </ul>
        </Panel>
        <Panel title="Business income and profit" action={<Link className="btn" href="/business">Business lab</Link>}>
          {year.business_income || year.business_expense ? <Chart label="Business income and profit by month" data={byMonth} xFormat="month" unit={{ kind: "money", currency: cur }} series={[{ key: "income", name: "Income", color: "#338ced", type: "bar" }, { key: "profit", name: "Profit", color: "#00a888", type: "bar" }]} /> : <Empty>No business entries in the last 12 months.</Empty>}
        </Panel>
        <Panel title="Practice portfolios" simulated note="Results of simulated trades. They say nothing certain about real investing.">
          {practice.length ? <TableScroll><table className="table"><thead><tr><th>Portfolio</th><th className="num">Value</th><th className="num">Result</th></tr></thead><tbody>{practice.map((v) => <tr key={v.portfolio.id}><td><Link className="link" href={`/invest/${v.market}?view=portfolio&id=${v.portfolio.id}`}>{v.portfolio.name}</Link></td><td className="num">{money(v.value, v.portfolio.currency)}</td><td className={`num ${v.result > 0 ? "text-good" : v.result < 0 ? "text-bad" : ""}`}>{signedPercent(v.result / v.portfolio.startingCash)}</td></tr>)}</tbody></table></TableScroll> : <p className="text-sm text-soft">No practice portfolio yet. <Link className="link" href="/invest">Open Investments</Link></p>}
        </Panel>
      </div>
      <Panel title="Financial independence" className="mt-5" action={<Link className="btn" href="/settings#independence">Change assumptions</Link>} note={target ? `Target: ${money(settings.fiMonthlySpending, cur)} a month at a withdrawal rate of ${settings.withdrawalRate}% needs ${money(target, cur)}.` : undefined}>
        {target ? (
          <div className="grid gap-8 lg:grid-cols-[1fr_1.6fr]">
            <div><p className="text-3xl font-semibold">{percent(bal.productive / target, 1)}</p><p className="mt-1 mb-4 text-soft">of the target is covered by {money(bal.productive, cur)} in productive assets.</p><Meter value={bal.productive / target} label="Financial independence" /><p className="mt-4 text-sm text-soft">You set aside {money(saving, cur)} a month on average over the last three full months.</p></div>
            <Independence start={bal.productive} saving={saving} target={target} currency={cur} />
          </div>
        ) : <Empty action={<Link className="btn" href="/settings#independence">Set your monthly spending</Link>}>Enter how much you want to be able to spend each month to see your target and progress.</Empty>}
      </Panel>
      <Panel title="Study log" className="mt-5" action={<a className="btn" href="/api/export?what=study" download>Export CSV</a>}>
        {learning.study.length ? (
          <ul className="divide-y divide-line/60 text-sm">{learning.study.slice(0, 20).map((s) => <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-1.5"><span className="w-24 text-soft">{date(s.date)}</span><Tag color={PILLAR_COLORS[s.pillar as PillarId]}>{findPillar(s.pillar)?.short}</Tag><span>{s.minutes} min</span><span className="min-w-0 flex-1 truncate text-soft">{s.note}</span><DeleteButton action={deleteStudy} values={{ id: s.id }} what={`the entry of ${date(s.date)}`} /></li>)}</ul>
        ) : <p className="text-sm text-soft">Nothing logged yet.</p>}
      </Panel>
    </>
  );
}
