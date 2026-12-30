import { expect, it } from "vitest";
import { AUTOMATION_TEMPLATES } from "@/content/automation-templates";
import { fromGraph, stepsSchema, toGraph } from "./agent";
import { check } from "./automation";

it("reads and rebuilds every example without losing anything", () => {
  for (const t of AUTOMATION_TEMPLATES) {
    const steps = stepsSchema.parse(fromGraph(t.graph)), again = toGraph(steps);
    expect(fromGraph(again)).toEqual(steps);
    expect(check(again).map((i) => i.text)).toEqual(check(t.graph).map((i) => i.text));
  }
});
it("explains mistakes the agent can correct", () => {
  const start = { key: "trigger", type: "manual", name: "Start", config: {}, after: [] };
  const next = (x: object) => [start, { key: "a", type: "task", name: "A", config: { title: "x" }, after: [{ step: "trigger", path: "next" }], ...x }];
  expect(() => toGraph(next({ type: "sms" }))).toThrow(/no kind of step/);
  expect(() => toGraph(next({ config: { text: "x" } }))).toThrow(/title, days/);
  expect(() => toGraph(next({ after: [{ step: "b", path: "next" }] }))).toThrow(/earlier/);
});
import { readFileSync } from "node:fs";
import { N8N_EXAMPLE, STARTER_SKILLS } from "@/content/skills";
it("keeps the starter skills within the limits of the form", () => {
  expect(new Set(STARTER_SKILLS.map((s) => s.id)).size).toBe(STARTER_SKILLS.length);
  for (const s of STARTER_SKILLS) { expect(s.name.length).toBeLessThanOrEqual(80); expect(s.description.length).toBeLessThanOrEqual(300); expect(s.instructions.length).toBeLessThan(20_000); expect(s.id.length).toBeLessThanOrEqual(40); }
});
it("keeps the Claude plugin in step with the app (npm run skills)", () => {
  for (const s of STARTER_SKILLS) expect(readFileSync(`claude-plugin/skills/${s.id}/SKILL.md`, "utf8")).toContain(s.instructions);
});
it("ships an n8n example that is switched off, connected and free of credentials", () => {
  const flow = JSON.parse(N8N_EXAMPLE) as { active: boolean; nodes: { name: string; credentials?: unknown }[]; connections: Record<string, { main: { node: string }[][] }> };
  const names = flow.nodes.map((n) => n.name);
  expect(flow.active).toBe(false);
  expect(flow.nodes.some((n) => n.credentials)).toBe(false);
  for (const [from, { main }] of Object.entries(flow.connections)) { expect(names).toContain(from); for (const c of main.flat()) expect(names).toContain(c.node); }
});
