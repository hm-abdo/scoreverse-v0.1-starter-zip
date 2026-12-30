import "server-only";
import { and, count, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { PILLAR_IDS } from "@/content";
import { getDb } from "@/db";
import { automationRuns, automations, automationSecrets, projects, tasks, TRANSACTION_KINDS, transactions } from "@/db/schema";
import { fromGraph, stepsSchema, toGraph } from "@/lib/agent";
import { check, graphSchema, structure } from "@/lib/automation";
import { addDays, addMonths, isRealDate, today } from "@/lib/dates";
import { totals } from "@/lib/finance";
import { UserError } from "../action";
import { enqueue, execute, sampleInput } from "../automation/engine";
import { emailReady, records, sendEmail } from "../automation/steps";
import { findAutomation, setEnabled, updateAutomation } from "../automation/store";
import { readSkills } from "./skills";
import { getBalance, getGoals, getSettings } from "../data";

type Tool<S extends z.ZodType = z.ZodType> = {
  about: string;
  input: S;
  /** "read" and "add" run at once in a chat; "ask" always waits for the user. */
  level: "read" | "add" | "ask";
  /** One line for the user, in plain words. */
  summary: (input: z.infer<S>, userId: string) => string | Promise<string>;
  run: (input: z.infer<S>, userId: string) => Promise<unknown>;
};
const tool = <S extends z.ZodType>(t: Tool<S>) => t as unknown as Tool;
const id = z.uuid();
const date = z.string().refine(isRealDate, "Use a real date as YYYY-MM-DD.").describe("YYYY-MM-DD");
const built = (steps: z.infer<typeof stepsSchema>) => {
  let graph;
  try { graph = toGraph(steps); } catch (e) { throw new UserError((e as Error).message); }
  const wrong = structure(graph);
  if (wrong) throw new UserError(wrong);
  return graph;
};
const ownProject = async (projectId: string, userId: string) => {
  const [p] = await (await getDb()).select().from(projects).where(and(eq(projects.id, projectId), eq(projects.userId, userId)));
  if (!p) throw new UserError("This project does not exist.");
  return p;
};
const automationName = async (automationId: string, userId: string) => (await findAutomation(automationId, userId)).name;

const openSkill = async (skill: string, userId: string) => {
  const found = (await readSkills(userId)).find((s) => s.id === skill && s.enabled);
  if (!found) throw new UserError("There is no such skill, or it is switched off.");
  return found;
};

export const TOOLS: Record<string, Tool> = {
  get_setup: tool({
    about: "Shows which services are connected on the server (email, saved keys), so you know what can work. Keys themselves are never visible.",
    input: z.object({}), level: "read", summary: () => "Checked what is connected",
    run: async (_, userId) => ({
      today: today(), ai: true, email: emailReady() ? "connected" : "not connected: the user must set SMTP_URL and MAIL_FROM on the server",
      savedKeys: await (await getDb()).select({ name: automationSecrets.name, host: automationSecrets.host }).from(automationSecrets).where(eq(automationSecrets.userId, userId)),
    }),
  }),
  use_skill: tool({
    about: "Opens one of the skills named in <context>: the user's instructions for a kind of work. Open the fitting skill before you start such work.",
    input: z.object({ skill: z.string().max(40).describe("The id from the list") }), level: "read", summary: async ({ skill }, u) => `Used the skill "${(await openSkill(skill, u)).name}"`,
    run: async ({ skill }, userId) => { const { name, instructions } = await openSkill(skill, userId); return { name, instructions }; },
  }),
  read_records: tool({
    about: "Reads the user's open tasks, planned and active projects, or study sessions of the last seven days.",
    input: z.object({ what: z.enum(["tasks", "projects", "learning"]) }), level: "read", summary: ({ what }) => `Read your ${what === "learning" ? "study sessions" : what}`,
    run: async ({ what }, userId) => {
      const db = await getDb();
      if (what === "tasks") return db.select({ id: tasks.id, title: tasks.title, due: tasks.due, done_on: tasks.doneOn, project_id: tasks.projectId }).from(tasks).where(eq(tasks.userId, userId)).orderBy(desc(tasks.createdAt)).limit(200).then((r) => r.filter((t) => !t.done_on));
      if (what === "projects") return db.select({ id: projects.id, title: projects.title, status: projects.status, pillar: projects.pillar, deadline: projects.deadline, objective: projects.objective, notes: projects.notes }).from(projects).where(and(eq(projects.userId, userId), inArray(projects.status, ["planned", "active"]))).limit(50).then((r) => r.map((p) => ({ ...p, notes: p.notes.slice(0, 1500) })));
      return records(what, userId);
    },
  }),
  read_finances: tool({
    about: "Reads financial totals of the last three months, net worth and goals. The user is asked first, because this sends financial data to the AI provider. Use it only when the request needs it.",
    input: z.object({ reason: z.string().max(300).describe("Why it is needed, for the user") }), level: "ask", summary: () => "Read your financial totals and send them to the AI provider",
    run: async (_, userId) => {
      const months = [2, 1, 0].map((n) => addMonths(today().slice(0, 7), -n));
      const rows = await (await getDb()).select().from(transactions).where(eq(transactions.userId, userId));
      const [{ assets, liabilities, netWorth }, goals, { currency }] = await Promise.all([getBalance(userId), getGoals(userId), getSettings(userId)]);
      return { currency, months: months.map((month) => ({ month, ...totals(rows.filter((r) => r.date.startsWith(month))) })), assets, liabilities, netWorth, goals: goals.map((g) => ({ ...g, id: undefined, userId: undefined })) };
    },
  }),
  create_tasks: tool({
    about: "Adds up to 20 tasks to the dashboard or to a project.",
    input: z.object({ tasks: z.array(z.object({ title: z.string().trim().min(1).max(300), due_in_days: z.number().int().min(0).max(365).nullable() })).min(1).max(20), project_id: id.nullable() }),
    level: "add", summary: ({ tasks: t }) => (t.length === 1 ? `Add the task "${t[0]!.title}"` : `Add ${t.length} tasks`),
    run: async ({ tasks: list, project_id }, userId) => {
      if (project_id) await ownProject(project_id, userId);
      return { created: await (await getDb()).insert(tasks).values(list.map((t) => ({ userId, projectId: project_id, title: t.title, due: t.due_in_days === null ? null : addDays(today(), t.due_in_days) }))).returning({ id: tasks.id, title: tasks.title, due: tasks.due }) };
    },
  }),
  complete_task: tool({
    about: "Marks one task as done. Only when the user says it is done.",
    input: z.object({ task_id: id }), level: "add",
    summary: async ({ task_id }, userId) => { const [t] = await (await getDb()).select({ title: tasks.title }).from(tasks).where(and(eq(tasks.id, task_id), eq(tasks.userId, userId))); return `Mark "${t?.title ?? "a task"}" as done`; },
    run: async ({ task_id }, userId) => {
      const rows = await (await getDb()).update(tasks).set({ doneOn: today() }).where(and(eq(tasks.id, task_id), eq(tasks.userId, userId))).returning({ id: tasks.id });
      if (!rows.length) throw new UserError("This task does not exist.");
      return { done: true };
    },
  }),
  create_project: tool({
    about: "Creates a project with an objective and notes. Use the notes for plans, offers and drafts the user should keep.",
    input: z.object({ title: z.string().trim().min(1).max(200), pillar: z.enum(PILLAR_IDS), objective: z.string().trim().min(1).max(2000), deadline: date.nullable(), notes: z.string().max(20_000) }),
    level: "add", summary: ({ title }) => `Create the project "${title}"`,
    run: async (input, userId) => { const [p] = await (await getDb()).insert(projects).values({ ...input, userId }).returning({ id: projects.id }); return { id: p!.id, page: `/projects/${p!.id}` }; },
  }),
  add_project_note: tool({
    about: "Adds text to the end of a project's notes.",
    input: z.object({ project_id: id, text: z.string().trim().min(1).max(20_000) }), level: "add",
    summary: async ({ project_id }, userId) => `Add a note to "${(await ownProject(project_id, userId)).title}"`,
    run: async ({ project_id, text }, userId) => {
      const p = await ownProject(project_id, userId);
      const notes = p.notes ? `${p.notes}\n\n${text}` : text;
      if (notes.length > 50_000) throw new UserError("The notes of this project are full.");
      await (await getDb()).update(projects).set({ notes }).where(and(eq(projects.id, project_id), eq(projects.userId, userId)));
      return { saved: true };
    },
  }),
  list_automations: tool({
    about: "Lists the automations with their id, state and last run.",
    input: z.object({}), level: "read", summary: () => "Looked at your automations",
    run: async (_, userId) => {
      const db = await getDb();
      const [rows, last] = await Promise.all([
        db.select({ id: automations.id, name: automations.name, description: automations.description, on: automations.enabled, next_run: automations.nextRunAt }).from(automations).where(eq(automations.userId, userId)).limit(100),
        db.selectDistinctOn([automationRuns.automationId], { id: automationRuns.automationId, status: automationRuns.status, error: automationRuns.error, at: automationRuns.createdAt }).from(automationRuns).where(eq(automationRuns.userId, userId)).orderBy(automationRuns.automationId, desc(automationRuns.createdAt)),
      ]);
      return rows.map((r) => { const l = last.find((x) => x.id === r.id); return { ...r, last_run: l ? { status: l.status, error: l.error, at: l.at } : null }; });
    },
  }),
  read_automation: tool({
    about: "Reads the steps of one automation and what is still missing.",
    input: z.object({ automation_id: id }), level: "read", summary: async ({ automation_id }, u) => `Opened "${await automationName(automation_id, u)}"`,
    run: async ({ automation_id }, userId) => { const a = await findAutomation(automation_id, userId); const g = graphSchema.parse(a.graph); return { name: a.name, on: a.enabled, steps: fromGraph(g), missing: check(g).map((i) => i.text) }; },
  }),
  create_automation: tool({
    about: "Creates a new automation. It is saved switched off. The answer lists what is still missing.",
    input: z.object({ name: z.string().trim().min(1).max(100), description: z.string().max(1000), steps: stepsSchema }), level: "add", summary: ({ name }) => `Create the automation "${name}", switched off`,
    run: async ({ name, description, steps }, userId) => {
      const graph = built(steps);
      const db = await getDb();
      const [n] = await db.select({ n: count() }).from(automations).where(eq(automations.userId, userId));
      if ((n?.n ?? 0) >= 100) throw new UserError("There are already 100 automations.");
      const [a] = await db.insert(automations).values({ userId, name, description, graph }).returning({ id: automations.id });
      return { id: a!.id, page: `/automations/${a!.id}`, on: false, missing: check(graph).map((i) => i.text) };
    },
  }),
  update_automation: tool({
    about: "Replaces all steps of an automation. Read it first and send every step, changed or not. The user is asked first.",
    input: z.object({ automation_id: id, steps: stepsSchema }), level: "ask", summary: async ({ automation_id }, u) => `Replace the steps of "${await automationName(automation_id, u)}"`,
    run: async ({ automation_id, steps }, userId) => { const graph = built(steps); await updateAutomation(automation_id, userId, { graph }); return { saved: true, missing: check(graph).map((i) => i.text) }; },
  }),
  switch_automation: tool({
    about: "Switches an automation on or off. The user is asked first.",
    input: z.object({ automation_id: id, on: z.boolean() }), level: "ask", summary: async ({ automation_id, on }, u) => `Switch ${on ? "on" : "off"} "${await automationName(automation_id, u)}"`,
    run: async ({ automation_id, on }, userId) => { await setEnabled(automation_id, userId, on); return { on }; },
  }),
  run_automation: tool({
    about: "Runs an automation once for real, with the sample data of its start, and returns the result of each step. The user is asked first.",
    input: z.object({ automation_id: id }), level: "ask", summary: async ({ automation_id }, u) => `Run "${await automationName(automation_id, u)}" now, for real`,
    run: async ({ automation_id }, userId) => {
      const a = await findAutomation(automation_id, userId);
      const run = await enqueue(a.id, "manual", sampleInput(graphSchema.parse(a.graph)));
      await execute(run);
      const [r] = await (await getDb()).select().from(automationRuns).where(eq(automationRuns.id, run));
      return { status: r?.status, error: r?.error, steps: r?.steps.map((s) => ({ name: s.name, status: s.status, output: s.output, error: s.error, missing: s.missing })) };
    },
  }),
  send_email: tool({
    about: "Sends a plain text email from the user's address. The user sees the whole email and is asked first.",
    input: z.object({ to: z.string().trim().min(3).max(1000).describe("Up to 10 addresses, separated by commas. Never guess an address."), subject: z.string().trim().min(1).max(300), text: z.string().trim().min(1).max(20_000) }),
    level: "ask", summary: ({ to }) => `Send an email to ${to}`,
    run: async ({ to, subject, text }) => { if (!emailReady()) throw new UserError("Email is not connected. Set SMTP_URL and MAIL_FROM on the server."); return sendEmail(to, subject, text); },
  }),
  add_transaction: tool({
    about: "Records one real income, expense, saving or investment in Finances. Only with an amount the user stated. The user is asked first.",
    input: z.object({ date, kind: z.enum(TRANSACTION_KINDS), amount: z.number().positive().max(1e12), category: z.string().max(80), description: z.string().max(300) }),
    level: "ask", summary: ({ kind, amount }) => `Record ${amount} as ${kind.replace("_", " ")}`,
    run: async (input, userId) => { await (await getDb()).insert(transactions).values({ ...input, userId }); return { saved: true }; },
  }),
};
