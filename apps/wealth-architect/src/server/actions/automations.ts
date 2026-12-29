"use server";
import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { AUTOMATION_TEMPLATES, BLANK } from "@/content/automation-templates";
import { getDb } from "@/db";
import { automations, automationSecrets } from "@/db/schema";
import { check, graphSchema, structure, type Graph } from "@/lib/automation";
import { action, f, UserError } from "../action";
import { dueAt } from "../automation/engine";
import { encrypt } from "../automation/secrets";
import { needs } from "../automation/steps";

function assertReady(graph: Graph) {
  const problem = check(graph)[0]?.text ?? graph.nodes.map((n) => needs(n.type)).find(Boolean);
  if (problem) throw new UserError(problem);
}

export const createAutomation = action(z.object({ template: z.string().default("") }), async ({ template }, user) => {
  const t = AUTOMATION_TEMPLATES.find((x) => x.id === template);
  const [row] = await (await getDb()).insert(automations).values({ userId: user.id, name: t?.name ?? "New automation", description: t?.description ?? "", graph: t?.graph ?? BLANK }).returning({ id: automations.id });
  redirect(`/automations/${row!.id}`);
});

const graphField = z.string().max(1_000_000).transform((text, ctx) => { try { return JSON.parse(text) as unknown; } catch { ctx.addIssue("The automation could not be read."); return z.NEVER; } }).pipe(graphSchema);
export const saveAutomation = action(z.object({ id: f.id, name: f.text("Name", 100), dailyLimit: f.number("Runs per day", 1, 5000).pipe(z.number().int("Runs per day must be a whole number.")), graph: graphField }), async ({ id, ...input }, user) => {
  const wrong = structure(input.graph);
  if (wrong) throw new UserError(wrong);
  const db = await getDb();
  const mine = and(eq(automations.id, id), eq(automations.userId, user.id));
  const [old] = await db.select({ enabled: automations.enabled }).from(automations).where(mine);
  if (!old) throw new UserError("This automation no longer exists.");
  if (old.enabled) try { assertReady(input.graph); } catch (e) { throw e instanceof UserError ? new UserError(`Not saved, because this automation is on. ${e.message} Fix this or switch it off first.`) : e; }
  await db.update(automations).set({ ...input, nextRunAt: old.enabled ? dueAt(input.graph) : null }).where(mine);
  return "Saved.";
});

export const switchAutomation = action(z.object({ id: f.id, enabled: z.enum(["true", "false"]) }), async ({ id, enabled }, user) => {
  const db = await getDb();
  const mine = and(eq(automations.id, id), eq(automations.userId, user.id));
  const [row] = await db.select().from(automations).where(mine);
  if (!row) throw new UserError("This automation no longer exists.");
  const on = enabled === "true";
  const graph = graphSchema.safeParse(row.graph);
  if (on) { if (!graph.success) throw new UserError("This automation is damaged."); assertReady(graph.data); }
  await db.update(automations).set({ enabled: on, nextRunAt: on && graph.success ? dueAt(graph.data) : null }).where(mine);
  return on ? "Switched on." : "Switched off.";
});

export const renewAddress = action(z.object({ id: f.id }), async ({ id }, user) => {
  await (await getDb()).update(automations).set({ token: randomBytes(24).toString("base64url") }).where(and(eq(automations.id, id), eq(automations.userId, user.id)));
  return "New address created. The old one no longer works.";
});
export const deleteAutomation = action(z.object({ id: f.id }), async ({ id }, user) => {
  await (await getDb()).delete(automations).where(and(eq(automations.id, id), eq(automations.userId, user.id)));
  redirect("/automations");
});

export const saveSecret = action(
  z.object({
    name: z.string().trim().regex(/^[A-Za-z][A-Za-z0-9_]{0,30}$/, "Use letters, digits and _ for the name, starting with a letter."),
    host: z.string().trim().toLowerCase().transform((h) => h.replace(/^https?:\/\//, "").replace(/\/.*$/, "")).pipe(z.string().regex(/^[a-z0-9.-]+(:\d+)?$/, "Enter only the host, such as api.example.com.")),
    value: z.string().trim().min(8, "The key is too short (8 characters at least).").max(5000, "The key is too long."),
  }),
  async ({ value, ...input }, user) => {
    const stored = { ...input, value: encrypt(value) };
    await (await getDb()).insert(automationSecrets).values({ ...stored, userId: user.id }).onConflictDoUpdate({ target: [automationSecrets.userId, automationSecrets.name], set: stored });
    return "Key saved.";
  },
);
export const deleteSecret = action(z.object({ id: f.id }), async ({ id }, user) => {
  await (await getDb()).delete(automationSecrets).where(and(eq(automationSecrets.id, id), eq(automationSecrets.userId, user.id)));
  return "Key deleted.";
});
