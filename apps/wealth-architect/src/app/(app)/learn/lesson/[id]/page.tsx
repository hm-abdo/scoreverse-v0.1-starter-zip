import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { ActionForm, Area, Hidden, Input, Submit } from "@/components/form";
import { External, Md, Notice, Panel, Tag } from "@/components/ui";
import { findLesson, LESSONS, PILLAR_COLORS } from "@/content";
import { getDb } from "@/db";
import { lessonProgress } from "@/db/schema";
import { date } from "@/lib/format";
import { saveLesson } from "@/server/actions/learning";
import { requireUser } from "@/server/auth";

type Props = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: findLesson((await params).id)?.lesson.title };
}

export default async function LessonPage({ params }: Props) {
  const user = await requireUser();
  const ref = findLesson((await params).id);
  if (!ref) notFound();
  const { pillar, module, lesson } = ref;
  const [progress] = await (await getDb()).select().from(lessonProgress).where(and(eq(lessonProgress.userId, user.id), eq(lessonProgress.lessonId, lesson.id)));
  const siblings = LESSONS.filter((l) => l.pillar.id === pillar.id);
  const index = siblings.findIndex((l) => l.lesson.id === lesson.id);
  const previous = siblings[index - 1];
  const following = siblings[index + 1];
  const lastInModule = module.lessons.at(-1)!.id === lesson.id;
  return (
    <article>
      <p className="mb-3 text-sm text-soft"><Link className="link" href={`/learn/${pillar.id}`}>{pillar.name}</Link> / {module.title}</p>
      <h1 className="text-2xl font-semibold sm:text-3xl">{lesson.title}</h1>
      <p className="mt-3 mb-7 flex flex-wrap gap-2"><Tag color={PILLAR_COLORS[pillar.id]}>{module.level}</Tag><Tag>{lesson.minutes} min</Tag>{progress?.completedAt && <Tag color="var(--color-good)">Completed {date(progress.completedAt.toISOString())}</Tag>}</p>
      <div className="grid gap-x-10 gap-y-8 xl:grid-cols-[minmax(0,1fr)_25rem]">
        <div>
          <div className="mb-8 max-w-[68ch] border-l-2 border-emerald pl-4">
            <h2 className="font-semibold">After this lesson you can</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-soft">{lesson.objectives.map((o) => <li key={o}>{o}</li>)}</ul>
          </div>
          <Md>{lesson.body}</Md>
          {pillar.warning && <div className="mt-8"><Notice>{pillar.warning}</Notice></div>}
          <h2 className="mt-10 mb-2 font-semibold">Resources</h2>
          <ul className="space-y-1 text-sm">{module.resources.map((r) => <li key={r.url}><External href={r.url}>{r.label}</External></li>)}</ul>
        </div>
        <div className="xl:sticky xl:top-8 xl:self-start">
          <Panel title="Exercise">
            <p className="mb-5 text-sm leading-relaxed">{lesson.exercise}</p>
            <ActionForm action={saveLesson}>
              <Hidden values={{ lessonId: lesson.id }} />
              <Area label="Your answer" name="exercise" rows={7} defaultValue={progress?.exercise} hint="Write what you did and what you found." />
              <Area label="Private notes" name="notes" rows={3} defaultValue={progress?.notes} />
              {!progress?.completedAt && <Input label="Minutes spent" name="minutes" type="number" min={0} max={1440} step={1} defaultValue={lesson.minutes} hint="Added to your study time when you complete the lesson." />}
              {progress?.completedAt && <Hidden values={{ minutes: "0" }} />}
              <div className="flex flex-wrap gap-2">
                {!progress?.completedAt && <Submit name="intent" value="complete">Complete lesson</Submit>}
                <Submit name="intent" value="save" className="btn">Save</Submit>
                {progress?.completedAt && <Submit name="intent" value="reopen" className="btn btn-quiet">Reopen lesson</Submit>}
              </div>
            </ActionForm>
            <p className="mt-4 border-t border-line pt-4 text-sm"><Link className="link" href={`/mentor?lesson=${lesson.id}`}>Discuss this lesson with the mentor</Link></p>
          </Panel>
        </div>
      </div>
      <nav aria-label="Lessons" className="mt-10 flex flex-wrap justify-between gap-3 border-t border-line pt-5 text-sm">
        <span>{previous && <Link className="link" href={`/learn/lesson/${previous.lesson.id}`}>Previous: {previous.lesson.title}</Link>}</span>
        <span>{lastInModule ? <Link className="link" href={`/learn/quiz/${module.id}`}>Next: module quiz</Link> : following && <Link className="link" href={`/learn/lesson/${following.lesson.id}`}>Next: {following.lesson.title}</Link>}</span>
      </nav>
    </article>
  );
}
