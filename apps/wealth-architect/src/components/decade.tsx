import { FIRST_YEAR, LAST_YEAR, PHASES, currentPhase } from "@/content/roadmap";
import { PILLAR_COLORS, type PillarId } from "@/content";
import { decadeProgress } from "@/lib/dates";
import { percent } from "@/lib/format";
import type { pillarStats } from "@/lib/learning";
import Link from "next/link";

/** 2026–2036 drawn to scale, with the four phases and today's position. */
export function Decade({ day }: { day: string }) {
  const now = decadeProgress(day);
  const phase = currentPhase(day);
  const years = Array.from({ length: LAST_YEAR - FIRST_YEAR + 1 }, (_, i) => FIRST_YEAR + i);
  return (
    <div className="relative pt-7">
      <div className="absolute top-0 h-8 w-px bg-emerald lg:h-full" style={{ left: `${now * 100}%` }}>
        <span className={`absolute top-0 text-xs font-medium whitespace-nowrap text-emerald ${now > 0.8 ? "right-2" : "left-2"}`}>Today, {percent(now)} of the decade</span>
      </div>
      <ol className="flex gap-1">
        {PHASES.map((p) => (
          <li key={p.id} style={{ flex: p.to - p.from + 1 }} aria-current={p.id === phase.id ? "step" : undefined} className={`min-w-0 border-t-4 pt-2 ${p.id === phase.id ? "border-emerald" : p.to < phase.from ? "border-edge" : "border-line"}`}>
            <p className={`text-[0.6875rem] leading-snug sm:text-sm ${p.id === phase.id ? "font-medium sm:font-semibold" : "text-soft"}`}>{p.name}</p>
          </li>
        ))}
      </ol>
      <div className="mt-2 flex text-xs text-soft" aria-hidden>
        {years.map((y) => <span key={y} className="flex-1 border-l border-line pl-1"><span className="hidden sm:inline">{y}</span><span className="sm:hidden">{String(y).slice(2)}</span></span>)}
      </div>
    </div>
  );
}

/** Five pillars as an elevation drawing: width is the planned share of study time, fill is mastery, the beam is overall progress. */
export function PillarElevation({ stats, allocation, overall }: { stats: ReturnType<typeof pillarStats>[]; allocation: Record<string, number>; overall: number }) {
  const columns = stats.map((s) => `minmax(3.1rem, ${Math.max(1, allocation[s.pillar.id] ?? 0)}fr)`).join(" ");
  return (
    <div>
      <div className="relative h-7 overflow-hidden bg-raised" style={{ clipPath: "polygon(3% 0, 97% 0, 100% 100%, 0 100%)" }}>
        <div className="absolute inset-y-0 left-0 bg-emerald/35" style={{ width: `${overall * 100}%` }} />
        <p className="relative px-5 pt-1 text-center text-sm font-medium">Curriculum {percent(overall)} complete</p>
      </div>
      <div className="grid gap-1.5 pt-1.5 sm:gap-3" style={{ gridTemplateColumns: columns }}>
        {stats.map((s) => {
          const color = PILLAR_COLORS[s.pillar.id as PillarId];
          return (
            <Link key={s.pillar.id} href={`/learn/${s.pillar.id}`} className="group min-w-0" aria-label={`${s.pillar.name}: mastery ${percent(s.mastery)}, ${s.lessonsDone} of ${s.lessonsTotal} lessons, ${allocation[s.pillar.id] ?? 0}% of study time`}>
              <div className="hatch relative h-36 border border-line bg-navy group-hover:border-edge sm:h-44">
                <div className="absolute inset-x-0 bottom-0" style={{ height: `${Math.max(s.mastery * 100, 1.5)}%`, background: color }} />
              </div>
              <div className="border-t-2 border-edge pt-2">
                <p className="truncate text-[0.6875rem] font-medium sm:text-sm">{s.pillar.short}</p>
                <p className="text-lg font-semibold">{percent(s.mastery)}</p>
                <p className="text-xs text-soft">{s.lessonsDone}/{s.lessonsTotal}<span className="hidden sm:inline"> lessons</span></p>
              </div>
            </Link>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-soft">Height shows mastery: half from completed lessons, half from quiz scores. Width shows the planned share of study time.</p>
    </div>
  );
}
