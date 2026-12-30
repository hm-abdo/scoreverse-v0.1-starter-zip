import { z } from "zod";
import { defaults, stepType, STEP_TYPES, type Graph } from "./automation";

/* The compact form in which the agent reads and writes automations. */

export const stepsSchema = z.array(z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]{0,30}$/).describe('Unique short name, used in {{key.value}}. The first step must be "trigger".'),
  type: z.string().describe("Kind of step"),
  name: z.string().min(1).max(80).describe("What the step does, in the user's language"),
  config: z.record(z.string(), z.string()).describe("Field id to value. Every value is text."),
  after: z.array(z.object({ step: z.string().describe("Key of the earlier step"), path: z.string().describe('Its way out: "next", or for condition "yes"/"no", for each "item"/"done"') })).describe("Empty for the trigger"),
})).min(1).max(60);
export type AgentStep = z.infer<typeof stepsSchema>[number];

export function toGraph(steps: AgentStep[]): Graph {
  const depth = new Map<string, number>(), rows = new Map<number, number>();
  const nodes = steps.map((s) => {
    const type = stepType(s.type);
    if (!type) throw new Error(`There is no kind of step called "${s.type}".`);
    const unknown = Object.keys(s.config).find((k) => !type.fields.some((f) => f.id === k));
    if (unknown) throw new Error(`The step "${s.key}" has no field "${unknown}". Its fields are: ${type.fields.map((f) => f.id).join(", ")}.`);
    for (const a of s.after) if (!depth.has(a.step)) throw new Error(`"${s.key}" follows "${a.step}", which must come earlier in the list.`);
    const column = s.after.length ? Math.max(...s.after.map((a) => depth.get(a.step)!)) + 1 : 0;
    depth.set(s.key, column);
    const row = rows.get(column) ?? 0; rows.set(column, row + 1);
    return { id: s.key, type: s.type, key: s.key, name: s.name, x: column * 250, y: 60 + row * 140, config: { ...defaults(s.type), ...s.config } };
  });
  return { nodes, edges: steps.flatMap((s) => s.after.map((a) => ({ from: a.step, out: a.path, to: s.key }))) };
}
/** Steps in an order in which every step follows the ones before it. */
export function fromGraph(g: Graph): AgentStep[] {
  const key = new Map(g.nodes.map((n) => [n.id, n.key]));
  const left = [...g.nodes], placed = new Set<string>(), out: AgentStep[] = [];
  while (left.length) {
    const i = Math.max(0, left.findIndex((n) => g.edges.every((e) => e.to !== n.id || placed.has(e.from))));
    const [n] = left.splice(i, 1);
    placed.add(n!.id);
    out.push({ key: n!.key, type: n!.type, name: n!.name, config: Object.fromEntries(Object.entries(n!.config).filter(([, v]) => v !== "")), after: g.edges.filter((e) => e.to === n!.id).map((e) => ({ step: key.get(e.from)!, path: e.out })) });
  }
  return out;
}
export const STEP_GUIDE = STEP_TYPES.map((t) => `- ${t.id} (${t.group}): ${t.about}${t.outs.length > 1 ? ` Ways out: ${t.outs.map(([o]) => o).join(", ")}.` : ""}\n${t.fields.map((f) => `  - ${f.id}${f.required ? " (required)" : ""}: ${f.label}.${f.options ? ` One of: ${f.options.map(([v]) => v).join(", ")}.` : ""}${f.hint ? ` ${f.hint}` : ""}${f.placeholder ? ` Example: ${JSON.stringify(f.placeholder)}` : ""}`).join("\n")}`).join("\n");

/* What the screen shows. */
export type AgentAction = { id: string; tool: string; summary: string; input: Record<string, unknown>; status: "pending" | "approved" | "running" | "done" | "failed" | "declined"; result: string };
export type AgentItem = { kind: "user" | "agent"; text: string } | { kind: "action"; action: AgentAction };
export type AgentView = { id: string; title: string; status: "idle" | "working" | "waiting" | "failed"; error: string | null; items: AgentItem[] };
