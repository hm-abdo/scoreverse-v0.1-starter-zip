import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq } from "drizzle-orm";
import { DeleteButton } from "@/components/form";
import { MentorChat } from "@/components/mentor-chat";
import { Notice, PageHeader, Panel, Tag } from "@/components/ui";
import { findLesson, findModule, PILLAR_COLORS } from "@/content";
import { getDb } from "@/db";
import { mentorMessages, mentorThreads } from "@/db/schema";
import { hours, percent } from "@/lib/format";
import { PASS_MARK, suggestNext, weeklyPlan } from "@/lib/learning";
import { deleteThread } from "@/server/actions/mentor";
import { requireUser } from "@/server/auth";
import { getLearning, getProjects, getSettings } from "@/server/data";
import { mentorEnabled } from "@/server/mentor";

export const metadata: Metadata = { title: "Mentor" };

export default async function MentorPage({ searchParams }: { searchParams: Promise<{ thread?: string; lesson?: string }> }) {
  const user = await requireUser();
  const { thread = "", lesson: lessonId = "" } = await searchParams;
  const db = await getDb();
  const [threads, learning, settings, projects] = await Promise.all([
    db.select().from(mentorThreads).where(eq(mentorThreads.userId, user.id)).orderBy(desc(mentorThreads.updatedAt)).limit(30),
    getLearning(user.id), getSettings(user.id), getProjects(user.id),
  ]);
  const validThread = /^[0-9a-f-]{36}$/i.test(thread);
  const [current] = validThread ? await db.select().from(mentorThreads).where(and(eq(mentorThreads.id, thread), eq(mentorThreads.userId, user.id))) : [];
  if (thread && !current) notFound();
  const messages = current ? await db.select({ role: mentorMessages.role, content: mentorMessages.content }).from(mentorMessages).where(eq(mentorMessages.threadId, current.id)).orderBy(asc(mentorMessages.createdAt)) : [];
  const lesson = findLesson(lessonId)?.lesson;
  const enabled = mentorEnabled();
  const next = suggestNext(settings.allocation, learning.recent, learning.done, learning.best);
  const plan = weeklyPlan(settings.allocation, settings.weeklyHours, learning.done);
  const gaps = [...learning.latest.values()].flatMap((a) => {
    const ref = findModule(a.moduleId);
    if (!ref) return [];
    const wrong = ref.module.quiz.filter((q, i) => q.answer !== a.answers[i]);
    return wrong.length ? [{ ...ref, wrong, score: a.score / a.total }] : [];
  }).sort((a, b) => a.score - b.score);

  const study = (
    <div className="space-y-5">
      <Panel title="Recommended next lesson" note="Calculated from your records. Works without AI.">
        {next ? <><p className="font-medium"><Link className="link" href={"lesson" in next ? `/learn/lesson/${next.lesson.lesson.id}` : `/learn/quiz/${next.quiz.id}`}>{"lesson" in next ? next.lesson.lesson.title : `Quiz: ${next.quiz.title}`}</Link></p><p className="mt-1.5 text-sm text-soft">{next.reason}</p></> : <p className="text-sm text-soft">You have completed the curriculum.</p>}
      </Panel>
      <Panel title="Knowledge gaps" note="From your latest attempt at each quiz.">
        {gaps.length ? (
          <ul className="space-y-4 text-sm">
            {gaps.map((g) => (
              <li key={g.module.id}>
                <p className="font-medium"><Link className="link" href={`/learn/quiz/${g.module.id}`}>{g.module.title}</Link> <span className={g.score >= PASS_MARK ? "text-soft" : "text-bad"}>{percent(g.score)}</span></p>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-soft">{g.wrong.map((q) => <li key={q.prompt}>{q.prompt}</li>)}</ul>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-soft">{learning.attempts.length ? "No wrong answers in your latest quizzes." : "Take a module quiz to find your first gaps."}</p>}
      </Panel>
      <Panel title="Your learning plan" note={`${settings.weeklyHours} hours a week, split by your shares.`}>
        <ul className="space-y-2.5 text-sm">
          {plan.filter((p) => p.minutes).map((p) => <li key={p.pillar.id} className="flex items-baseline gap-3"><Tag color={PILLAR_COLORS[p.pillar.id]}>{hours(p.minutes)}</Tag><span>{p.lessons[0] ? <Link className="link" href={`/learn/lesson/${p.lessons[0].lesson.id}`}>{p.lessons[0].lesson.title}</Link> : `${p.pillar.short}: practise in a project`}</span></li>)}
        </ul>
      </Panel>
    </div>
  );

  return (
    <>
      <PageHeader title="Mentor" intro="Explains subjects, sets exercises, reviews your work and separates what is established from what is assumed.">
        {current && <Link className="btn" href="/mentor">New conversation</Link>}
      </PageHeader>
      {!enabled && (
        <div className="mb-6"><Notice tone="info" title="The conversation is not connected yet">
          Add an Anthropic API key as ANTHROPIC_API_KEY on the server and restart the app. Until then you can use the study guidance below, which is calculated from your own records.
        </Notice></div>
      )}
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="min-w-0">
          {enabled ? (
            <>
              <MentorChat key={current?.id ?? `new-${lessonId}`} threadId={current?.id ?? null} initial={messages} projects={projects.map((p) => ({ id: p.id, title: p.title }))} draft={!current && lesson ? `I am working on the lesson "${lesson.title}". ` : ""} />
              <p className="mt-3 max-w-[70ch] text-xs text-soft">Your messages, learning progress, project titles and the selected project's notes are sent to Anthropic. Your financial records are not. The mentor can be wrong and gives education, not financial advice.</p>
            </>
          ) : messages.length > 0 ? <Panel title={current!.title}><div className="space-y-4 text-sm">{messages.map((m, i) => <p key={i} className="whitespace-pre-wrap"><strong>{m.role === "user" ? "You" : "Mentor"}:</strong> {m.content}</p>)}</div></Panel> : study}
          {threads.length > 0 && (
            <Panel title="Conversations" className="mt-8">
              <ul className="divide-y divide-line/60 text-sm">
                {threads.map((t) => <li key={t.id} className="flex items-center justify-between gap-3 py-1.5"><Link className="link min-w-0 truncate" aria-current={t.id === current?.id ? "page" : undefined} href={`/mentor?thread=${t.id}`}>{t.title}</Link><DeleteButton action={deleteThread} values={{ id: t.id }} what="this conversation" /></li>)}
              </ul>
            </Panel>
          )}
        </div>
        {(enabled || messages.length > 0) && study}
      </div>
    </>
  );
}
