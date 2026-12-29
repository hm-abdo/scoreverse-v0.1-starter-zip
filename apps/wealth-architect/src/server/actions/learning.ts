"use server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { findLesson, findModule, findPillar, PILLAR_IDS } from "@/content";
import { getDb } from "@/db";
import { certificates, lessonProgress, milestones, quizAttempts, studySessions } from "@/db/schema";
import { PHASES } from "@/content/roadmap";
import { today } from "@/lib/dates";
import { PASS_MARK, pillarStats } from "@/lib/learning";
import { action, f, UserError } from "../action";
import { getLearning } from "../data";

const lessonId = z.string().refine((id) => findLesson(id), "Unknown lesson.");
const minutes = f.number("Minutes", 0, 1440).pipe(z.number().int("Use whole minutes."));

export const saveLesson = action(
  z.object({ lessonId, exercise: f.optionalText("Your answer", 20_000), notes: f.optionalText("Notes", 20_000), intent: z.enum(["save", "complete", "reopen"]), minutes }),
  async ({ lessonId, exercise, notes, intent, minutes }, user) => {
    const db = await getDb();
    if (intent === "complete" && exercise.length < 20) throw new UserError("Write what you did in the exercise (at least 20 characters) before completing the lesson.");
    const pillar = findLesson(lessonId)!.pillar.id;
    await db.transaction(async (tx) => {
      const completed = intent === "save" ? {} : { completedAt: intent === "complete" ? new Date() : null };
      await tx.insert(lessonProgress).values({ userId: user.id, lessonId, exercise, notes, ...completed })
        .onConflictDoUpdate({ target: [lessonProgress.userId, lessonProgress.lessonId], set: { exercise, notes, ...completed } });
      if (intent === "complete" && minutes > 0) await tx.insert(studySessions).values({ userId: user.id, pillar, minutes, date: today(), note: findLesson(lessonId)!.lesson.title });
    });
    return { save: "Saved.", complete: "Lesson completed.", reopen: "Lesson reopened." }[intent];
  },
);

export const submitQuiz = action(z.object({ moduleId: z.string() }).loose(), async (input, user) => {
  const module = findModule(input.moduleId)?.module;
  if (!module) throw new UserError("Unknown quiz.");
  const answers = module.quiz.map((_, i) => {
    const value = (input as Record<string, unknown>)[`q${i}`];
    return typeof value === "string" && /^[0-3]$/.test(value) ? Number(value) : -1;
  });
  if (answers.includes(-1)) throw new UserError("Answer every question first.");
  const score = module.quiz.filter((question, i) => question.answer === answers[i]).length;
  await (await getDb()).insert(quizAttempts).values({ userId: user.id, moduleId: module.id, score, total: module.quiz.length, answers });
  return score / module.quiz.length >= PASS_MARK ? `Passed: ${score} of ${module.quiz.length} correct.` : `${score} of ${module.quiz.length} correct. You need ${Math.ceil(module.quiz.length * PASS_MARK)} to pass.`;
});

export const logStudy = action(z.object({ pillar: z.enum(PILLAR_IDS), minutes: minutes.pipe(z.number().min(1, "Enter at least one minute.")), date: f.date(), note: f.optionalText("Note", 300) }), async (input, user) => {
  if (input.date > today()) throw new UserError("Study time cannot be in the future.");
  await (await getDb()).insert(studySessions).values({ ...input, userId: user.id });
  return "Study time logged.";
});
export const deleteStudy = action(z.object({ id: f.id }), async ({ id }, user) => {
  await (await getDb()).delete(studySessions).where(and(eq(studySessions.id, id), eq(studySessions.userId, user.id)));
  return "Entry deleted.";
});

export const issueCertificate = action(z.object({ pillar: z.enum(PILLAR_IDS) }), async ({ pillar: id }, user) => {
  const pillar = findPillar(id)!;
  const { done, best } = await getLearning(user.id);
  if (!pillarStats(pillar, done, best).complete) throw new UserError("Complete every lesson and pass every quiz first.");
  const averageScore = Math.round((pillar.modules.reduce((sum, m) => sum + (best.get(m.id) ?? 0), 0) / pillar.modules.length) * 100);
  await (await getDb()).insert(certificates).values({ userId: user.id, pillar: id, averageScore }).onConflictDoNothing();
  return "Certificate issued.";
});

const milestoneIds = new Set(PHASES.flatMap((p) => p.milestones.map((m) => m.id)));
export const toggleMilestone = action(z.object({ id: z.string().refine((id) => milestoneIds.has(id), "Unknown milestone."), done: z.enum(["true", "false"]) }), async ({ id, done }, user) => {
  const db = await getDb();
  if (done === "true") await db.insert(milestones).values({ userId: user.id, milestoneId: id, reachedOn: today() }).onConflictDoNothing();
  else await db.delete(milestones).where(and(eq(milestones.userId, user.id), eq(milestones.milestoneId, id)));
  return done === "true" ? "Milestone reached." : "Milestone reopened.";
});
