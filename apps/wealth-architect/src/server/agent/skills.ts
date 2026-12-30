import "server-only";
import { asc, eq } from "drizzle-orm";
import { cache } from "react";
import { STARTER_SKILLS } from "@/content/skills";
import { getDb } from "@/db";
import { agentSkills } from "@/db/schema";

export type Skill = { id: string; name: string; description: string; instructions: string; enabled: boolean; starter: boolean; changed: boolean };

/** Starter skills with the user's changes, then the user's own skills. */
export async function readSkills(userId: string): Promise<Skill[]> {
  const rows = await (await getDb()).select().from(agentSkills).where(eq(agentSkills.userId, userId)).orderBy(asc(agentSkills.createdAt));
  const text = ({ name, description, instructions }: Pick<Skill, "name" | "description" | "instructions">) => ({ name, description, instructions });
  return [
    ...STARTER_SKILLS.map((s) => {
      const own = rows.find((r) => r.starter === s.id);
      return { id: s.id, ...text(own ?? s), enabled: own?.enabled ?? true, starter: true, changed: Boolean(own && JSON.stringify(text(own)) !== JSON.stringify(text(s))) };
    }),
    ...rows.filter((r) => !r.starter).map((r) => ({ id: r.id, ...text(r), enabled: r.enabled, starter: false, changed: false })),
  ];
}
export const getSkills = cache(readSkills);

/** What the agent is told about skills with each message. The instructions follow only when it opens one. */
export async function skillContext(userId: string, chosen: string | null) {
  const list = (await readSkills(userId)).filter((s) => s.enabled);
  const pick = list.find((s) => s.id === chosen);
  return `Skills you can open with use_skill:\n${list.map((s) => `- ${s.id}: ${s.name}. ${s.description}`).join("\n") || "none"}${pick ? `\nThe user chose the skill ${pick.id} for this message. Open it first.` : ""}`;
}
