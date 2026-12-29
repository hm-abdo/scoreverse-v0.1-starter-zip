import { ai } from "./pillars/ai";
import { business } from "./pillars/business";
import { bvc } from "./pillars/bvc";
import { crypto } from "./pillars/crypto";
import { sales } from "./pillars/sales";
import type { Lesson, Module, Pillar, PillarId } from "./types";

export * from "./types";
export const PILLARS: Pillar[] = [ai, sales, business, bvc, crypto];

export type LessonRef = { pillar: Pillar; module: Module; lesson: Lesson };
export const LESSONS: LessonRef[] = PILLARS.flatMap((pillar) => pillar.modules.flatMap((module) => module.lessons.map((lesson) => ({ pillar, module, lesson }))));
export const MODULES = PILLARS.flatMap((pillar) => pillar.modules.map((module) => ({ pillar, module })));

const lessonIndex = new Map(LESSONS.map((ref) => [ref.lesson.id, ref]));
export const findLesson = (id: string) => lessonIndex.get(id);
export const findModule = (id: string) => MODULES.find((m) => m.module.id === id);
export const findPillar = (id: string) => PILLARS.find((p) => p.id === id);
export const pillarName = (id: string) => findPillar(id)?.name ?? id;
export const DEFAULT_ALLOCATION = Object.fromEntries(PILLARS.map((p) => [p.id, p.defaultShare])) as Record<PillarId, number>;

/** Validated for colour-blind separation on the panel colour. Order and colour stay fixed per pillar. */
export const PILLAR_COLORS: Record<PillarId, string> = { ai: "#338ced", sales: "#e76624", business: "#00a888", bvc: "#d28e05", crypto: "#e24d8b" };
