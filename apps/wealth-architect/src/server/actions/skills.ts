"use server";
import { and, count, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { STARTER_SKILLS } from "@/content/skills";
import { getDb } from "@/db";
import { agentSkills } from "@/db/schema";
import { action, f, UserError } from "../action";
import { readSkills } from "../agent/skills";

const key = z.string().max(40).refine((v) => STARTER_SKILLS.some((s) => s.id === v) || z.uuid().safeParse(v).success, "This skill no longer exists.");
const isStarter = (id: string) => STARTER_SKILLS.some((s) => s.id === id);
const find = async (id: string, userId: string) => {
  const skill = (await readSkills(userId)).find((s) => s.id === id);
  if (!skill) throw new UserError("This skill no longer exists.");
  return skill;
};
async function store(id: string, userId: string, values: { name: string; description: string; instructions: string; enabled: boolean }) {
  const db = await getDb();
  if (isStarter(id)) await db.insert(agentSkills).values({ ...values, userId, starter: id }).onConflictDoUpdate({ target: [agentSkills.userId, agentSkills.starter], set: values });
  else await db.update(agentSkills).set(values).where(and(eq(agentSkills.id, id), eq(agentSkills.userId, userId)));
}

export const saveSkill = action(
  z.object({ id: z.preprocess((v) => v || null, key.nullable()), name: f.text("Name", 80), description: f.text("When to use it", 300), instructions: f.text("Instructions", 20_000) }),
  async ({ id, ...input }, user) => {
    // One line each, because the agent gets them as a list.
    const values = { ...input, name: input.name.replace(/\s+/g, " "), description: input.description.replace(/\s+/g, " ") };
    if (id) { await store(id, user.id, { ...values, enabled: (await find(id, user.id)).enabled }); return "Skill saved."; }
    const db = await getDb();
    const [n] = await db.select({ n: count() }).from(agentSkills).where(and(eq(agentSkills.userId, user.id), isNull(agentSkills.starter)));
    if ((n?.n ?? 0) >= 30) throw new UserError("You can have 30 skills of your own. Delete one first.");
    await db.insert(agentSkills).values({ ...values, userId: user.id });
    return "Skill added.";
  },
);
export const switchSkill = action(z.object({ id: key, enabled: z.enum(["true", "false"]) }), async ({ id, enabled }, user) => {
  const { name, description, instructions } = await find(id, user.id);
  await store(id, user.id, { name, description, instructions, enabled: enabled === "true" });
  return enabled === "true" ? "Switched on." : "Switched off.";
});
/** Deletes an own skill, or brings back the original text of a starter skill. */
export const removeSkill = action(z.object({ id: key }), async ({ id }, user) => {
  await (await getDb()).delete(agentSkills).where(and(eq(agentSkills.userId, user.id), isStarter(id) ? eq(agentSkills.starter, id) : eq(agentSkills.id, id)));
  return isStarter(id) ? "The original is back." : "Skill deleted.";
});
