import { describe, expect, it } from "vitest";
import { AUTOMATION_TEMPLATES, BLANK } from "@/content/automation-templates";
import { isPublicAddress } from "@/server/automation/http";
import { check, fill, fillJson, nextRun, parseAiFields, parseHeaders, structure, test as compare, type Graph } from "./automation";

describe("values", () => {
  const scope = { trigger: { body: { name: "Salma $& {{ai.x}}", tags: ["a", "b"], n: 0 } } };
  it("keeps types, fills text once and reports gaps", () => {
    const missing = new Set<string>();
    expect(fill("{{trigger.body.tags}}", scope)).toEqual(["a", "b"]);
    expect(fill("{{ trigger.body.n }}", scope)).toBe(0);
    expect(fill("Hi {{trigger.body.name}}, {{trigger.body.tags[1]}}{{trigger.nope}}", scope, missing)).toBe("Hi Salma $& {{ai.x}}, b");
    expect([...missing]).toEqual(["trigger.nope"]);
  });
  it("does not reach inherited properties", () => { expect(fill("{{trigger.constructor.name}}{{trigger.__proto__}}", scope)).toBe(""); });
  it("cannot be broken out of JSON", () => {
    expect(fillJson(JSON.parse('{"a":"{{x}}","b":["n: {{x}}"]}'), { x: '","admin":true,"' })).toEqual({ a: '","admin":true,"', b: ['n: ","admin":true,"'] });
  });
});
describe("tests", () => {
  it("compares numbers as numbers", () => { expect(compare("100", "greater", "59")).toBe(true); expect(compare(9, "greater", "59")).toBe(false); expect(compare("1,5", "less", "2")).toBe(true); });
  it("refuses to compare words", () => { expect(() => compare("", "greater", "59")).toThrow(/numbers/); });
  it("knows empty", () => { expect(compare([], "empty", "")).toBe(true); expect(compare(0, "empty", "")).toBe(false); });
});
describe("checks", () => {
  it("accepts every example except for what the user must fill in", () => {
    for (const t of AUTOMATION_TEMPLATES) expect(check(t.graph).map((i) => i.text).filter((x) => !/"To" is empty/.test(x)), t.id).toEqual([]);
  });
  const link = (g: Graph, from: string, to: string): Graph => ({ ...g, edges: [...g.edges, { from, out: "next", to }] });
  it("finds loops, later references and loose steps", () => {
    const task = (id: string, title: string) => ({ id, type: "task", key: id, name: id, x: 0, y: 0, config: { title, days: "" } });
    const g = link(link({ ...BLANK, nodes: [...BLANK.nodes, task("a", "{{b.title}}"), task("b", "x")] }, "start", "a"), "a", "b");
    expect(check(g)[0]?.text).toMatch(/earlier step/);
    expect(structure(link(g, "b", "a"))).toMatch(/loop/);
    expect(check({ ...g, edges: g.edges.slice(0, 1) }).some((i) => /not connected/.test(i.text))).toBe(true);
  });
  it("allows keys only in web requests", () => {
    const g: Graph = { nodes: [...BLANK.nodes, { id: "t", type: "task", key: "task", name: "T", x: 0, y: 0, config: { title: "{{secret.CRM}}", days: "" } }], edges: [{ from: "start", out: "next", to: "t" }] };
    expect(check(g)[0]?.text).toMatch(/saved keys/);
  });
  it("reads field formats", () => {
    expect(parseAiFields("score: number, 0 to 100\nok: yes/no")).toEqual([{ name: "score", type: "number", about: "0 to 100" }, { name: "ok", type: "yes/no", about: "" }]);
    expect(() => parseHeaders("Host: evil")).toThrow(); expect(parseHeaders("X-A: b: c")).toEqual([["X-A", "b: c"]]);
  });
});
describe("schedule", () => {
  const at = (iso: string) => new Date(iso);
  it("uses the local time", () => {
    expect(nextRun({ every: "day", time: "08:00" }, at("2026-12-29T09:00:00Z"), "Europe/Paris").toISOString()).toBe("2026-12-30T07:00:00.000Z");
    expect(nextRun({ every: "week", weekday: "1", time: "08:00" }, at("2026-12-29T09:00:00Z"), "UTC").toISOString()).toBe("2027-01-04T08:00:00.000Z");
    expect(nextRun({ every: "month", monthday: "28", time: "23:30" }, at("2026-12-29T09:00:00Z"), "UTC").toISOString()).toBe("2027-01-28T23:30:00.000Z");
    expect(nextRun({ every: "minutes", minutes: "30" }, at("2026-12-29T09:30:00Z"), "UTC").toISOString()).toBe("2026-12-29T10:00:00.000Z");
  });
  it("keeps the hour when the clocks change", () => { expect(nextRun({ every: "day", time: "08:00" }, at("2026-03-28T12:00:00Z"), "Europe/Paris").toISOString()).toBe("2026-03-29T06:00:00.000Z"); });
});
it("keeps private networks out of reach", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "169.254.169.254", "172.20.0.1", "192.168.1.1", "100.64.0.1", "0.0.0.0", "::1", "::ffff:127.0.0.1", "fe80::1", "fd00::1", "2002:7f00:1::", "64:ff9b::7f00:1"]) expect(isPublicAddress(ip), ip).toBe(false);
  for (const ip of ["1.1.1.1", "172.32.0.1", "2606:4700::1111"]) expect(isPublicAddress(ip), ip).toBe(true);
});
