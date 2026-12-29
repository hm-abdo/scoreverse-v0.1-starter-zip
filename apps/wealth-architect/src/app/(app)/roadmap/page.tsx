import type { Metadata } from "next";
import { Decade } from "@/components/decade";
import { Check } from "@/components/form";
import { Meter, PageHeader, Panel } from "@/components/ui";
import { PHASES, currentPhase } from "@/content/roadmap";
import { getDb } from "@/db";
import { milestones } from "@/db/schema";
import { today } from "@/lib/dates";
import { date } from "@/lib/format";
import { toggleMilestone } from "@/server/actions/learning";
import { requireUser } from "@/server/auth";
import { eq } from "drizzle-orm";

export const metadata: Metadata = { title: "Roadmap" };

export default async function RoadmapPage() {
  const user = await requireUser();
  const now = today();
  const rows = await (await getDb()).select().from(milestones).where(eq(milestones.userId, user.id));
  const reached = new Map(rows.map((r) => [r.milestoneId, r.reachedOn]));
  const current = currentPhase(now);
  return (
    <>
      <PageHeader title="Roadmap 2026–2036" intro="Four phases, each with milestones you can prove. Tick one only when you could show the evidence to someone else." />
      <Decade day={now} />
      <div className="mt-8 grid gap-5 lg:grid-cols-2">
        {PHASES.map((p, i) => {
          const done = p.milestones.filter((m) => reached.has(m.id)).length;
          return (
            <Panel key={p.id} title={`${i + 1}. ${p.name}, ${p.from}–${p.to}`} note={p.focus} className={p.id === current.id ? "border-emerald/70" : ""} action={p.id === current.id ? <span className="text-sm font-medium text-emerald">Current phase</span> : undefined}>
              <Meter value={done / p.milestones.length} label={`${p.name} milestones`} />
              <p className="mt-2 text-sm text-soft">{done} of {p.milestones.length} milestones reached</p>
              <ul className="mt-3 divide-y divide-line/60 text-sm">
                {p.milestones.map((m) => (
                  <li key={m.id} className="flex py-2.5">
                    <Check action={toggleMilestone} id={m.id} done={reached.has(m.id)} label={m.text}>
                      {m.text}{reached.has(m.id) && <span className="mt-0.5 block text-xs text-soft">Reached {date(reached.get(m.id)!)}</span>}
                    </Check>
                  </li>
                ))}
              </ul>
            </Panel>
          );
        })}
      </div>
    </>
  );
}
