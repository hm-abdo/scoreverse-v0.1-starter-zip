import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { automations } from "@/db/schema";
import { check, graphSchema, structure, type Graph } from "@/lib/automation";
import { UserError } from "../action";
import { dueAt } from "./engine";
import { needs } from "./steps";

/* Changes to automations, shared by the editor and the agent. */

const gone = () => new UserError("This automation no longer exists.");
const mine = (id: string, userId: string) => and(eq(automations.id, id), eq(automations.userId, userId));
export async function findAutomation(id: string, userId: string) {
  const [row] = await (await getDb()).select().from(automations).where(mine(id, userId));
  if (!row) throw gone();
  return row;
}
function assertReady(graph: Graph) {
  const problem = check(graph)[0]?.text ?? graph.nodes.map((n) => needs(n.type)).find(Boolean);
  if (problem) throw new UserError(problem);
}
export async function updateAutomation(id: string, userId: string, input: { graph: Graph; name?: string; description?: string; dailyLimit?: number }) {
  const wrong = structure(input.graph);
  if (wrong) throw new UserError(wrong);
  const old = await findAutomation(id, userId);
  if (old.enabled) try { assertReady(input.graph); } catch (e) { throw e instanceof UserError ? new UserError(`Not saved, because this automation is on. ${e.message} Fix this or switch it off first.`) : e; }
  await (await getDb()).update(automations).set({ ...input, nextRunAt: old.enabled ? dueAt(input.graph) : null }).where(mine(id, userId));
}
export async function setEnabled(id: string, userId: string, on: boolean) {
  const row = await findAutomation(id, userId);
  const graph = graphSchema.safeParse(row.graph);
  if (on) { if (!graph.success) throw new UserError("This automation is damaged."); assertReady(graph.data); }
  await (await getDb()).update(automations).set({ enabled: on, nextRunAt: on && graph.success ? dueAt(graph.data) : null }).where(mine(id, userId));
}
