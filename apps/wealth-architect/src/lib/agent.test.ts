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
