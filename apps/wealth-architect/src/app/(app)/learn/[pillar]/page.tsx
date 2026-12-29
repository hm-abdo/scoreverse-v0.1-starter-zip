import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { ActionForm, Hidden, Submit } from "@/components/form";
import { LogStudy } from "@/components/study";
import { Meter, Notice, PageHeader, Panel, External, Tag } from "@/components/ui";
import { findPillar, PILLAR_COLORS } from "@/content";
import { getDb } from "@/db";
import { certificates } from "@/db/schema";
import { percent } from "@/lib/format";
import { modulePassed, pillarStats } from "@/lib/learning";
import { issueCertificate } from "@/server/actions/learning";
import { createProject } from "@/server/actions/projects";
import { requireUser } from "@/server/auth";
import { getLearning, getProjects } from "@/server/data";

type Props = { params: Promise<{ pillar: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: findPillar((await params).pillar)?.name };
}

export default async function PillarPage({ params }: Props) {
  const user = await requireUser();
  const pillar = findPillar((await params).pillar);
  if (!pillar) notFound();
  const [learning, projects, [certificate]] = await Promise.all([
    getLearning(user.id), getProjects(user.id),
    (await getDb()).select().from(certificates).where(and(eq(certificates.userId, user.id), eq(certificates.pillar, pillar.id))),
  ]);
  const s = pillarStats(pillar, learning.done, learning.best);
  return (
    <>
      <PageHeader title={pillar.name} intro={pillar.objective}><LogStudy pillar={pillar.id} /></PageHeader>
      {pillar.warning && <div className="mb-6"><Notice title="Before you start">{pillar.warning}</Notice></div>}
      <div className="mb-7 max-w-xl text-sm">
        <div className="mb-2 flex justify-between"><span>{s.lessonsDone} of {s.lessonsTotal} lessons</span><span>Mastery {percent(s.mastery)}</span></div>
        <Meter value={s.mastery} color={PILLAR_COLORS[pillar.id]} label="Mastery" />
      </div>
      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <div className="space-y-5">
          {pillar.modules.map((m) => {
            const best = learning.best.get(m.id);
            return (
              <Panel key={m.id} title={m.title} action={<Tag>{m.level}</Tag>}>
                <ul className="divide-y divide-line/60">
                  {m.lessons.map((l) => (
                    <li key={l.id} className="flex items-baseline justify-between gap-4 py-2.5">
                      <Link href={`/learn/lesson/${l.id}`} className="link">{l.title}</Link>
                      <span className={`shrink-0 text-sm ${learning.done.has(l.id) ? "text-good" : "text-soft"}`}>{learning.done.has(l.id) ? "Completed" : `${l.minutes} min`}</span>
                    </li>
                  ))}
                  <li className="flex items-baseline justify-between gap-4 py-2.5">
                    <Link href={`/learn/quiz/${m.id}`} className="link font-medium">Module quiz</Link>
                    <span className={`shrink-0 text-sm ${modulePassed(m, learning.best) ? "text-good" : "text-soft"}`}>{best === undefined ? `${m.quiz.length} questions` : `${modulePassed(m, learning.best) ? "Passed" : "Not passed"}, best ${percent(best)}`}</span>
                  </li>
                </ul>
                <p className="mt-3 text-sm text-soft">Resources: {m.resources.map((r, i) => <span key={r.url}>{i > 0 && ", "}<External href={r.url}>{r.label}</External></span>)}</p>
              </Panel>
            );
          })}
        </div>
        <div className="space-y-5">
          <Panel title="Certificate" note="Issued by this app for your own record. It is not an accredited qualification.">
            {certificate ? <Link className="btn btn-main" href={`/learn/certificate/${pillar.id}`}>Open certificate</Link>
              : s.complete ? <ActionForm action={issueCertificate}><Hidden values={{ pillar: pillar.id }} /><Submit>Issue certificate</Submit></ActionForm>
              : <p className="text-sm text-soft">Complete all {s.lessonsTotal} lessons and pass all {pillar.modules.length} quizzes to unlock it.</p>}
          </Panel>
          <Panel title="Practical projects" note="Start one to open its workspace in the project lab.">
            <ul className="space-y-4 text-sm">
              {pillar.projects.map((idea) => {
                const mine = projects.find((p) => p.title === idea.title);
                return (
                  <li key={idea.title}>
                    <p className="font-medium">{idea.title}</p>
                    <p className="mt-0.5 mb-2 text-soft">{idea.objective}</p>
                    {mine ? <Link className="link" href={`/projects/${mine.id}`}>Open project ({mine.status})</Link>
                      : <ActionForm action={createProject}><Hidden values={{ title: idea.title, objective: idea.objective, pillar: pillar.id }} /><Submit className="btn min-h-9">Start project</Submit></ActionForm>}
                  </li>
                );
              })}
            </ul>
          </Panel>
          <Panel title="Ways to earn"><ul className="list-disc space-y-1 pl-5 text-sm marker:text-emerald">{pillar.monetization.map((x) => <li key={x}>{x}</li>)}</ul></Panel>
        </div>
      </div>
    </>
  );
}
