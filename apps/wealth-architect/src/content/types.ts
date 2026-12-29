export const PILLAR_IDS = ["ai", "sales", "business", "bvc", "crypto"] as const;
export type PillarId = (typeof PILLAR_IDS)[number];
export type Level = "Beginner" | "Intermediate" | "Advanced";

export type Lesson = {
  /** Stable identifier stored with the user's progress. Never change one after release. */
  id: string;
  title: string;
  minutes: number;
  objectives: string[];
  /** Markdown. */
  body: string;
  exercise: string;
};
export type Question = { prompt: string; options: string[]; answer: number; why: string };
export type Module = {
  id: string;
  title: string;
  level: Level;
  lessons: Lesson[];
  quiz: Question[];
  resources: { label: string; url: string }[];
};
export type ProjectIdea = { title: string; objective: string };
export type Pillar = {
  id: PillarId;
  name: string;
  short: string;
  objective: string;
  defaultShare: number;
  modules: Module[];
  projects: ProjectIdea[];
  monetization: string[];
  warning?: string;
};

export const q = (prompt: string, options: string[], answer: number, why: string): Question => ({ prompt, options, answer, why });
