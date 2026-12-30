import "server-only";
import { and, asc, count, desc, eq, gte, inArray, isNull, lt, lte, notInArray } from "drizzle-orm";
import { getDb } from "@/db";
import { automationRuns, automations, tasks } from "@/db/schema";
import { asText, check, fill, graphSchema, nextRun, parseJson, triggerOf, type Graph, type GraphNode, type Scope, type StepLog } from "@/lib/automation";
import { today } from "@/lib/dates";
import { UserError } from "../action";
import { runStep } from "./steps";

const MAX_STEPS = 300;
const MAX_MS = 4 * 60_000;
const KEEP_RUNS = 100;
export const zone = () => process.env.APP_TIMEZONE || "Africa/Casablanca";

/** When a switched-on automation is next due; null when it does not run on a schedule. */
export function dueAt(graph: Graph, from = new Date()) {
  const t = triggerOf(graph);
  return t?.type === "schedule" ? nextRun(t.config, from, zone()) : null;
}

/** What a run started by hand works with. */
export const sampleInput = (graph: Graph): Record<string, unknown> => {
  const start = triggerOf(graph);
  if (start?.type === "schedule") return { date: today(), time: new Date().toISOString() };
  try { return { body: parseJson(start?.config.sample || "{}"), query: {} }; } catch { throw new UserError("The sample data is not valid JSON."); }
};

/** Adds a run to the queue, unless the automation has used up its runs for the last 24 hours. */
export async function enqueue(automationId: string, source: "manual" | "webhook" | "schedule", input: Record<string, unknown>): Promise<string> {
  return (await getDb()).transaction(async (tx) => {
    const [a] = await tx.select().from(automations).where(eq(automations.id, automationId)).for("update");
    if (!a) throw new UserError("This automation no longer exists.");
    const [used] = await tx.select({ n: count() }).from(automationRuns).where(and(eq(automationRuns.automationId, a.id), gte(automationRuns.createdAt, new Date(Date.now() - 86_400_000))));
    if ((used?.n ?? 0) >= a.dailyLimit) throw new UserError(`The limit of ${a.dailyLimit} runs in 24 hours is reached.`);
    const [run] = await tx.insert(automationRuns).values({ userId: a.userId, automationId, source, input: storable(input) }).returning({ id: automationRuns.id });
    return run!.id;
  });
}

/** PostgreSQL cannot store the character with code 0. */
const storable = <T,>(v: T): T => JSON.parse((JSON.stringify(v) ?? "null").replaceAll("\\u0000", "")) as T;
const shorten = (v: unknown) => { const s = storable(v), text = JSON.stringify(s); return text.length > 6000 ? `${text.slice(0, 6000)}… (shortened)` : s; };

export async function execute(runId: string): Promise<void> {
  const db = await getDb();
  // Only one server can turn "queued" into "running", so a run never happens twice.
  const [run] = await db.update(automationRuns).set({ status: "running", startedAt: new Date() }).where(and(eq(automationRuns.id, runId), eq(automationRuns.status, "queued"))).returning();
  if (!run) return;
  const [automation] = await db.select().from(automations).where(eq(automations.id, run.automationId));
  if (!automation) return;
  const steps: StepLog[] = [];
  let error: string | null = null;
  try {
    const graph = graphSchema.parse(automation.graph);
    const issue = check(graph)[0];
    if (issue) throw new UserError(issue.text);
    await walk(graph, run, steps);
  } catch (e) {
    if (!(e instanceof UserError)) console.error("Automation:", e);
    error = e instanceof UserError ? e.message : "The run stopped because of an unexpected error.";
  }
  await db.update(automationRuns).set({ status: error ? "failed" : "success", error, steps, finishedAt: new Date() }).where(and(eq(automationRuns.id, run.id), eq(automationRuns.status, "running")));
  if (error && run.source !== "manual") await report(automation);
  const keep = await db.select({ id: automationRuns.id }).from(automationRuns).where(eq(automationRuns.automationId, automation.id)).orderBy(desc(automationRuns.createdAt)).limit(Math.max(KEEP_RUNS, automation.dailyLimit));
  await db.delete(automationRuns).where(and(eq(automationRuns.automationId, automation.id), inArray(automationRuns.status, ["success", "failed"]), notInArray(automationRuns.id, keep.map((k) => k.id))));
}

async function walk(graph: Graph, run: typeof automationRuns.$inferSelect, steps: StepLog[]) {
  const db = await getDb();
  const until = Date.now() + MAX_MS;
  const follow = async (id: string, out: string, scope: Scope, item?: number) => {
    for (const edge of graph.edges.filter((e) => e.from === id && e.out === out)) await visit(graph.nodes.find((n) => n.id === edge.to)!, scope, item);
  };
  const visit = async (node: GraphNode, scope: Scope, item?: number): Promise<void> => {
    if (steps.length >= MAX_STEPS) throw new UserError(`The run stopped after ${MAX_STEPS} steps.`);
    if (Date.now() > until) throw new UserError("The run stopped because it took longer than four minutes.");
    const started = Date.now();
    const missing = new Set<string>();
    const log = async (entry: Pick<StepLog, "status" | "output" | "error">) => {
      steps.push({ nodeId: node.id, name: node.name, ms: Date.now() - started, ...entry, ...(missing.size && { missing: [...missing] }), ...(item !== undefined && { item }) });
      await db.update(automationRuns).set({ steps }).where(eq(automationRuns.id, run.id));
    };
    try {
      if (node.type === "each") {
        const value = fill(node.config.list ?? "", scope, missing);
        const list = Array.isArray(value) ? value : asText(value).split("\n").map((l) => l.trim()).filter(Boolean);
        if (list.length > 100) throw new UserError(`The list has ${list.length} items. At most 100 are possible.`);
        await log({ status: "success", output: { count: list.length } });
        for (const [i, x] of list.entries()) await follow(node.id, "item", { ...scope, item: x, [node.key]: { count: list.length } }, i + 1);
        return await follow(node.id, "done", { ...scope, [node.key]: { count: list.length } }, item);
      }
      let result: Awaited<ReturnType<typeof runStep>> | undefined;
      for (let tries = Number(node.config.retries) || 0; !result; tries--) {
        try { result = await runStep(node, { userId: run.userId, scope, missing }); }
        catch (e) { if (tries <= 0) throw e; await new Promise((r) => setTimeout(r, 2000)); }
      }
      await log({ status: "success", output: shorten(result.output) });
      await follow(node.id, result.out ?? "next", { ...scope, [node.key]: result.output }, item);
    } catch (e) {
      if (steps.at(-1)?.status === "failed" || steps.some((s) => s.status === "failed")) throw e;
      const known = e instanceof UserError || (e instanceof Error && e.constructor === Error);
      const text = known ? (e as Error).message : "Unexpected error.";
      if (!known) console.error("Automation step:", e);
      await log({ status: "failed", error: text });
      throw new UserError(`${node.name}: ${text}`);
    }
  };
  const start = triggerOf(graph)!;
  steps.push({ nodeId: start.id, name: start.name, status: "success", ms: 0, output: shorten(run.input) });
  await follow(start.id, "next", { trigger: run.input, today: today() });
}

/** A failed run nobody watched becomes one open task on the dashboard. */
async function report(a: typeof automations.$inferSelect) {
  const db = await getDb();
  const title = `Check the automation "${a.name}": a run failed`.slice(0, 300);
  const [open] = await db.select({ id: tasks.id }).from(tasks).where(and(eq(tasks.userId, a.userId), eq(tasks.title, title), isNull(tasks.doneOn)));
  if (!open) await db.insert(tasks).values({ userId: a.userId, title, due: today() });
}

/** Starts everything that is due. Safe to call from several servers at once. */
export async function tick(): Promise<number> {
  const db = await getDb();
  const now = new Date();
  // A run that lost its server is not repeated: its emails may already have been sent.
  await db.update(automationRuns).set({ status: "failed", error: "The server stopped during this run. It was not repeated.", finishedAt: now }).where(and(eq(automationRuns.status, "running"), lt(automationRuns.startedAt, new Date(now.getTime() - 10 * 60_000))));
  const due = await db.select().from(automations).where(and(eq(automations.enabled, true), lte(automations.nextRunAt, now))).limit(50);
  for (const a of due) {
    const graph = graphSchema.safeParse(a.graph);
    const next = graph.success ? dueAt(graph.data, now) : null;
    const claimed = await db.update(automations).set({ nextRunAt: next }).where(and(eq(automations.id, a.id), eq(automations.enabled, true), eq(automations.nextRunAt, a.nextRunAt!))).returning({ id: automations.id });
    if (claimed.length) await enqueue(a.id, "schedule", { date: today(), time: now.toISOString() }).catch((e) => { if (!(e instanceof UserError)) throw e; });
  }
  const queued = await db.select({ id: automationRuns.id }).from(automationRuns).where(eq(automationRuns.status, "queued")).orderBy(asc(automationRuns.createdAt)).limit(20);
  for (let i = 0; i < queued.length; i += 4) await Promise.all(queued.slice(i, i + 4).map((r) => execute(r.id)));
  return queued.length;
}
