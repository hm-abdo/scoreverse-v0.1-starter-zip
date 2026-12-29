import { MODULES, PILLARS, type LessonRef, type Module, type Pillar, LESSONS } from "@/content";

export const PASS_MARK = 0.75;
export type QuizBest = Map<string, number>;

/** Half of a module's mastery comes from its lessons and half from the best quiz score. */
export function moduleMastery(module: Module, done: Set<string>, best: QuizBest) {
  const lessons = module.lessons.filter((l) => done.has(l.id)).length / module.lessons.length;
  return 0.5 * lessons + 0.5 * (best.get(module.id) ?? 0);
}
export const modulePassed = (module: Module, best: QuizBest) => (best.get(module.id) ?? 0) >= PASS_MARK;
export const moduleComplete = (module: Module, done: Set<string>, best: QuizBest) => module.lessons.every((l) => done.has(l.id)) && modulePassed(module, best);

export function pillarStats(pillar: Pillar, done: Set<string>, best: QuizBest) {
  const lessons = pillar.modules.flatMap((m) => m.lessons);
  return {
    pillar,
    lessonsDone: lessons.filter((l) => done.has(l.id)).length,
    lessonsTotal: lessons.length,
    mastery: pillar.modules.reduce((s, m) => s + moduleMastery(m, done, best), 0) / pillar.modules.length,
    complete: pillar.modules.every((m) => moduleComplete(m, done, best)),
  };
}

/** Curriculum progress: every lesson and every passed quiz counts once. */
export function overallProgress(done: Set<string>, best: QuizBest) {
  const items = LESSONS.length + MODULES.length;
  return (LESSONS.filter((l) => done.has(l.lesson.id)).length + MODULES.filter((m) => modulePassed(m.module, best)).length) / items;
}

export type Suggestion = { pillar: Pillar; reason: string } & ({ lesson: LessonRef } | { quiz: Module });
/** Suggests the next step in the pillar that is furthest behind its planned share of study time. */
export function suggestNext(allocation: Record<string, number>, minutes: Record<string, number>, done: Set<string>, best: QuizBest): Suggestion | null {
  const total = Object.values(minutes).reduce((a, b) => a + b, 0);
  const ranked = PILLARS.map((pillar) => {
    const share = (allocation[pillar.id] ?? 0) / 100;
    return { pillar, share, actual: total ? (minutes[pillar.id] ?? 0) / total : 0 };
  }).sort((a, b) => b.share - b.actual - (a.share - a.actual) || b.share - a.share);
  for (const { pillar, share, actual } of ranked) {
    const reason = total
      ? `${pillar.name} received ${Math.round(actual * 100)}% of your study time in the last four weeks; your plan is ${Math.round(share * 100)}%.`
      : `${pillar.name} has the largest share of your plan (${Math.round(share * 100)}%).`;
    for (const module of pillar.modules) {
      const lesson = module.lessons.find((l) => !done.has(l.id));
      if (lesson) return { pillar, reason, lesson: { pillar, module, lesson } };
      if (!modulePassed(module, best)) return { pillar, reason, quiz: module };
    }
  }
  return null;
}

/** Splits weekly hours by plan and fills them with the next open lessons of each pillar. */
export function weeklyPlan(allocation: Record<string, number>, weeklyHours: number, done: Set<string>) {
  return PILLARS.map((pillar) => {
    const minutes = Math.round((weeklyHours * 60 * (allocation[pillar.id] ?? 0)) / 100);
    const lessons: LessonRef[] = [];
    let planned = 0;
    for (const module of pillar.modules) for (const lesson of module.lessons) {
      if (planned >= minutes || done.has(lesson.id)) continue;
      lessons.push({ pillar, module, lesson });
      planned += lesson.minutes;
    }
    return { pillar, minutes, lessons };
  });
}
