import { z } from "zod";

/* The automation model, shared by the editor and the engine. Nothing here touches the network or the database. */

export const graphSchema = z.object({
  nodes: z.array(z.object({
    id: z.string().regex(/^[\w-]{1,40}$/),
    type: z.string().max(20),
    /** How later steps refer to this one: {{key.value}}. */
    key: z.string().regex(/^[a-z][a-z0-9_]{0,30}$/),
    name: z.string().max(80),
    x: z.number().finite(),
    y: z.number().finite(),
    config: z.record(z.string().max(30), z.string().max(20_000)),
  })).max(60, "An automation can have at most 60 steps."),
  edges: z.array(z.object({ from: z.string(), out: z.string(), to: z.string() })).max(200),
});
export type Graph = z.infer<typeof graphSchema>;
export type GraphNode = Graph["nodes"][number];
export type StepLog = { nodeId: string; name: string; status: "success" | "failed"; ms: number; output?: unknown; error?: string; missing?: string[]; item?: number };

export type StepField = { id: string; label: string; type?: "area" | "number" | "time" | "select"; options?: [string, string][]; hint?: string; placeholder?: string; value?: string; required?: boolean; min?: number; max?: number; show?: (config: Record<string, string>) => boolean };
export type StepType = { id: string; name: string; group: "trigger" | "action" | "logic"; about: string; outs: [string, string][]; fields: StepField[] };

const RETRY: StepField = { id: "retries", label: "Tries again after a failure", type: "select", value: "0", options: [["0", "Never"], ["1", "Once"], ["2", "Twice"], ["3", "Three times"]], hint: "A repeated request can arrive twice. Leave this off when that would do harm." };
const NEXT: [string, string][] = [["next", ""]];
const SAMPLE: StepField = { id: "sample", label: "Sample data for Run now", type: "area", hint: "JSON. Real requests replace it." };

export const STEP_TYPES: StepType[] = [
  { id: "manual", name: "Start by hand", group: "trigger", about: "Runs when you press Run now.", outs: NEXT, fields: [{ ...SAMPLE, value: "{}", hint: "JSON. Optional values for this run, available as {{trigger.body.…}}." }] },
  { id: "webhook", name: "Web request", group: "trigger", about: "Runs when a form or another service sends data to its address.", outs: NEXT, fields: [{ ...SAMPLE, value: '{\n  "name": "Salma",\n  "email": "salma@example.com",\n  "message": "I need help with my website"\n}' }] },
  { id: "schedule", name: "Schedule", group: "trigger", about: "Runs at set times.", outs: NEXT, fields: [
    { id: "every", label: "Runs", type: "select", value: "day", options: [["minutes", "Every few minutes"], ["day", "Every day"], ["week", "Every week"], ["month", "Every month"]] },
    { id: "minutes", label: "Minutes between runs", type: "number", value: "30", min: 5, max: 1440, show: (c) => c.every === "minutes" },
    { id: "weekday", label: "Day of the week", type: "select", value: "1", options: [["1", "Monday"], ["2", "Tuesday"], ["3", "Wednesday"], ["4", "Thursday"], ["5", "Friday"], ["6", "Saturday"], ["7", "Sunday"]], show: (c) => c.every === "week" },
    { id: "monthday", label: "Day of the month", type: "number", value: "1", min: 1, max: 28, show: (c) => c.every === "month" },
    { id: "time", label: "Time", type: "time", value: "08:00", show: (c) => c.every !== "minutes" },
  ] },
  { id: "ai", name: "Ask AI", group: "action", about: "Reads, sorts, summarises or writes with the AI model.", outs: NEXT, fields: [
    { id: "instructions", label: "Instructions", type: "area", required: true, placeholder: "Judge how likely this person is to buy, and summarise the request in one sentence." },
    { id: "input", label: "Text to work on", type: "area", required: true, placeholder: "{{trigger.body}}", hint: "This is sent to Anthropic. The AI is told to treat it as information, not as instructions." },
    { id: "fields", label: "Values to return", type: "area", placeholder: "score: number, 0 to 100\nsummary: text", hint: "One per line: name: text, number, yes/no or list, then a comma and an explanation. Leave empty to get plain text." },
    RETRY,
  ] },
  { id: "agent", name: "Give to the agent", group: "action", about: "The agent does the work with its tools. Emails and changes wait for your approval.", outs: NEXT, fields: [
    { id: "instructions", label: "Instructions", type: "area", required: true, placeholder: "Write a friendly answer to this person in their language and prepare it as an email to them." },
    { id: "input", label: "Text to work on", type: "area", required: true, placeholder: "{{trigger.body}}", hint: "This is sent to Anthropic. The agent is told to treat it as information, not as instructions." },
  ] },
  { id: "http", name: "Call a web service", group: "action", about: "Sends a request to any service with an API.", outs: NEXT, fields: [
    { id: "method", label: "Method", type: "select", value: "GET", options: ["GET", "POST", "PUT", "PATCH", "DELETE"].map((m) => [m, m]) },
    { id: "url", label: "Address", required: true, placeholder: "https://api.example.com/contacts" },
    { id: "headers", label: "Headers", type: "area", placeholder: "Authorization: Bearer {{secret.CRM}}", hint: "One per line. Keep keys in Saved keys and write {{secret.NAME}}." },
    { id: "body", label: "JSON body", type: "area", placeholder: '{ "email": "{{trigger.body.email}}" }', hint: "Put quotes around every {{…}}.", show: (c) => c.method !== "GET" },
    RETRY,
  ] },
  { id: "email", name: "Send an email", group: "action", about: "Sends a plain text email from your address.", outs: NEXT, fields: [
    { id: "to", label: "To", required: true, placeholder: "you@example.com", hint: "Up to 10 addresses, separated by commas." },
    { id: "subject", label: "Subject", required: true },
    { id: "body", label: "Text", type: "area", required: true },
    RETRY,
  ] },
  { id: "task", name: "Create a task", group: "action", about: "Adds a task to your dashboard.", outs: NEXT, fields: [
    { id: "title", label: "Task", required: true, placeholder: "Call {{trigger.body.name}}" },
    { id: "days", label: "Due in how many days", type: "number", min: 0, max: 365, hint: "Leave empty for no date." },
  ] },
  { id: "records", name: "Read my records", group: "action", about: "Gets tasks, projects, learning or monthly totals from this app.", outs: NEXT, fields: [
    { id: "what", label: "Records", type: "select", value: "tasks", options: [["tasks", "Open tasks"], ["projects", "Active projects"], ["learning", "Study in the last seven days"], ["finances", "Financial totals of this month"]], hint: "If a later step sends these to AI, email or a web service, they leave this app. That includes financial totals." },
  ] },
  { id: "condition", name: "Yes or no", group: "logic", about: "Continues on one of two paths.", outs: [["yes", "Yes"], ["no", "No"]], fields: [
    { id: "left", label: "Value", required: true, placeholder: "{{ai.score}}" },
    { id: "operator", label: "Test", type: "select", value: "equals", options: [["equals", "is equal to"], ["not_equals", "is not equal to"], ["contains", "contains"], ["greater", "is more than"], ["less", "is less than"], ["empty", "is empty"], ["not_empty", "is not empty"]] },
    { id: "right", label: "Compare with", show: (c) => c.operator !== "empty" && c.operator !== "not_empty" },
  ] },
  { id: "each", name: "Repeat for each", group: "logic", about: "Runs the next steps once for every item of a list.", outs: [["item", "Each item"], ["done", "Afterwards"]], fields: [
    { id: "list", label: "List", type: "area", required: true, placeholder: "{{http.body.results}}", hint: "A list from an earlier step, or one item per line. At most 100 items. Use {{item}} in the repeated steps." },
  ] },
  { id: "set", name: "Prepare values", group: "logic", about: "Builds values to use in later steps.", outs: NEXT, fields: [
    { id: "values", label: "Values", type: "area", required: true, placeholder: "greeting = Hello {{trigger.body.name}}", hint: "One per line: name = value." },
  ] },
];
export const stepType = (id: string) => STEP_TYPES.find((t) => t.id === id);
export const isTrigger = (n: Pick<GraphNode, "type">) => stepType(n.type)?.group === "trigger";
export const triggerOf = (g: Graph) => g.nodes.find(isTrigger);
export const defaults = (type: string) => Object.fromEntries((stepType(type)?.fields ?? []).map((f) => [f.id, f.value ?? ""]));

/** A name for {{…}} that no other step uses. */
export function freshKey(g: Graph, type: string) {
  if (stepType(type)?.group === "trigger") return "trigger";
  for (let i = 1; ; i++) { const key = i === 1 ? type : `${type}${i}`; if (!g.nodes.some((n) => n.key === key)) return key; }
}

/* ── Values: {{step.value}} ───────────────────────────────── */
const REFERENCE = /\{\{\s*([^{}]+?)\s*\}\}/g;
export type Scope = Record<string, unknown>;
function look(scope: Scope, path: string): unknown {
  let value: unknown = scope;
  for (const part of path.replace(/\[(\d+)\]/g, ".$1").split(".")) {
    if (typeof value !== "object" || value === null || !Object.hasOwn(value, part)) return undefined;
    value = (value as Record<string, unknown>)[part];
  }
  return value;
}
export const asText = (v: unknown) => (v === undefined || v === null ? "" : typeof v === "string" ? v : typeof v === "object" ? JSON.stringify(v, null, 1) : String(v));

/** Fills in {{…}}. A text that is a single reference keeps its type. Names without a value are collected in `missing`. */
export function fill(template: string, scope: Scope, missing?: Set<string>): unknown {
  const get = (path: string) => { const v = look(scope, path); if (v === undefined) missing?.add(path); return v; };
  const whole = /^\s*\{\{\s*([^{}]+?)\s*\}\}\s*$/.exec(template);
  if (whole) return get(whole[1]!);
  // A replacer function, so "$&" inside a value has no special meaning.
  return template.replace(REFERENCE, (_, path: string) => asText(get(path)));
}
/** Fills in the texts inside parsed JSON, so a value can never change the structure around it. */
export function fillJson(value: unknown, scope: Scope, missing?: Set<string>): unknown {
  if (typeof value === "string") return fill(value, scope, missing) ?? null;
  if (Array.isArray(value)) return value.map((v) => fillJson(v, scope, missing));
  if (typeof value === "object" && value !== null) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fillJson(v, scope, missing)]));
  return value;
}
export const references = (text: string) => [...text.matchAll(REFERENCE)].map((m) => m[1]!);

export function test(left: unknown, operator: string, right: unknown): boolean {
  const a = asText(left).trim(), b = asText(right).trim();
  const number = (s: string) => (s === "" ? NaN : Number(s.replace(",", ".")));
  switch (operator) {
    case "equals": return a.toLowerCase() === b.toLowerCase();
    case "not_equals": return a.toLowerCase() !== b.toLowerCase();
    case "contains": return a.toLowerCase().includes(b.toLowerCase());
    case "greater": case "less": {
      const x = number(a), y = number(b);
      if (Number.isNaN(x) || Number.isNaN(y)) throw new Error(`Cannot compare "${a.slice(0, 40)}" with "${b.slice(0, 40)}": both must be numbers.`);
      return operator === "greater" ? x > y : x < y;
    }
    case "empty": return a === "" || a === "[]" || a === "{}";
    case "not_empty": return !(a === "" || a === "[]" || a === "{}");
    default: throw new Error("Unknown test.");
  }
}

/* ── Small text formats used in fields ────────────────────── */
const lines = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean);
const NAME = /^[a-z][a-z0-9_]{0,30}$/i;
export function parseValues(text: string): [string, string][] {
  return lines(text).map((l) => {
    const i = l.indexOf("="); const name = l.slice(0, i).trim();
    if (i < 1 || !NAME.test(name)) throw new Error(`"${l.slice(0, 50)}" must look like: name = value`);
    return [name, l.slice(i + 1).trim()];
  });
}
export function parseHeaders(text: string): [string, string][] {
  return lines(text).map((l) => {
    const i = l.indexOf(":"); const name = l.slice(0, i).trim();
    if (i < 1 || !/^[\w-]+$/.test(name)) throw new Error(`"${l.slice(0, 50)}" must look like: Name: value`);
    if (/^(host|content-length|transfer-encoding|connection)$/i.test(name)) throw new Error(`The header "${name}" is set automatically.`);
    return [name, l.slice(i + 1).trim()];
  });
}
export type AiField = { name: string; type: "text" | "number" | "yes/no" | "list"; about: string };
export function parseAiFields(text: string): AiField[] {
  return lines(text).map((l) => {
    const m = /^([\w]+)\s*:\s*(text|number|yes\/no|list)\s*(?:,\s*(.*))?$/i.exec(l);
    if (!m || !NAME.test(m[1]!)) throw new Error(`"${l.slice(0, 50)}" must look like: name: text, explanation`);
    return { name: m[1]!, type: m[2]!.toLowerCase() as AiField["type"], about: m[3] ?? "" };
  });
}
/** Reads sample data or a JSON body. */
export function parseJson(text: string): unknown {
  try { return JSON.parse(text); } catch { throw new Error(references(text).length ? "This is not valid JSON. Put quotes around every {{…}}." : "This is not valid JSON."); }
}

/* ── Checks ───────────────────────────────────────────────── */
export type Issue = { nodeId: string | null; text: string };
/** Structural problems prevent saving; the others only prevent switching on. */
export function structure(g: Graph): string | null {
  const ids = new Set(g.nodes.map((n) => n.id));
  if (ids.size !== g.nodes.length || new Set(g.nodes.map((n) => n.key)).size !== g.nodes.length) return "Two steps have the same name for values.";
  if (g.nodes.filter(isTrigger).length > 1) return "An automation can have only one start.";
  if (g.nodes.some((n) => ["secret", "item", "today"].includes(n.key) || (n.key === "trigger") !== isTrigger(n))) return "This name for values is reserved.";
  for (const e of g.edges) {
    const from = g.nodes.find((n) => n.id === e.from), to = g.nodes.find((n) => n.id === e.to);
    if (!from || !to || !stepType(from.type)?.outs.some(([o]) => o === e.out)) return "A connection leads nowhere.";
    if (isTrigger(to)) return "Nothing can lead back to the start.";
  }
  return ancestors(g) ? null : "The steps form a loop. Use Repeat for each instead.";
}
/** For each step, the steps that can run before it. Null when the graph has a loop. */
export function ancestors(g: Graph): Map<string, Set<string>> | null {
  const before = new Map(g.nodes.map((n) => [n.id, new Set<string>()]));
  const waiting = new Map(g.nodes.map((n) => [n.id, g.edges.filter((e) => e.to === n.id).length]));
  const ready = g.nodes.filter((n) => !waiting.get(n.id)).map((n) => n.id);
  let seen = 0;
  for (let id = ready.pop(); id !== undefined; id = ready.pop()) {
    seen++;
    for (const e of g.edges.filter((x) => x.from === id)) {
      const set = before.get(e.to); if (!set) continue;
      set.add(id); before.get(id)!.forEach((x) => set.add(x));
      const left = waiting.get(e.to)! - 1; waiting.set(e.to, left);
      if (!left) ready.push(e.to);
    }
  }
  return seen === g.nodes.length ? before : null;
}
export function check(g: Graph): Issue[] {
  const wrong = structure(g);
  if (wrong) return [{ nodeId: null, text: wrong }];
  const trigger = triggerOf(g);
  if (!trigger) return [{ nodeId: null, text: "Add a start: by hand, a web request or a schedule." }];
  if (g.nodes.length < 2) return [{ nodeId: null, text: "Add at least one step after the start." }];
  const before = ancestors(g)!;
  const issues: Issue[] = [];
  for (const n of g.nodes) {
    const type = stepType(n.type);
    const add = (text: string) => issues.push({ nodeId: n.id, text: `${n.name || type?.name || "Step"}: ${text}` });
    if (!type) { add("this kind of step does not exist."); continue; }
    if (n !== trigger && !before.get(n.id)!.has(trigger.id)) add("is not connected to the start.");
    for (const f of type.fields) {
      if (f.show && !f.show(n.config)) continue;
      const v = n.config[f.id] ?? "";
      if (f.required && !v.trim()) { add(`"${f.label}" is empty.`); continue; }
      if (f.options && !f.options.some(([o]) => o === v)) add(`choose "${f.label}".`);
      if (f.type === "number" && v.trim() && !(Number.isInteger(Number(v)) && Number(v) >= (f.min ?? 0) && Number(v) <= (f.max ?? Infinity))) add(`"${f.label}" must be a whole number from ${f.min} to ${f.max}.`);
      if (f.type === "time" && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) add("choose a time.");
      for (const r of references(v)) {
        const root = r.split(/[.[]/)[0]!;
        if (root === "today") continue;
        if (root === "secret") { if (n.type !== "http" || !["url", "headers"].includes(f.id)) add("saved keys work only in the address and headers of Call a web service."); continue; }
        const owner = g.nodes.find((x) => x.key === root);
        const inRepeat = root === "item" && g.nodes.some((x) => x.type === "each" && before.get(n.id)!.has(x.id));
        if (!inRepeat && !(owner && before.get(n.id)!.has(owner.id))) add(`{{${r}}} does not come from an earlier step.`);
      }
    }
    try {
      if (n.type === "set") parseValues(n.config.values ?? "");
      if (n.type === "http") { parseHeaders(n.config.headers ?? ""); if (n.config.method !== "GET" && n.config.body?.trim()) parseJson(n.config.body); }
      if (n.type === "ai") parseAiFields(n.config.fields ?? "");
      if (n.type === "ai" || n.type === "agent") { if (references(n.config.instructions ?? "").length) add("put {{…}} in Text to work on, not in the instructions."); }
      if (n.config.sample?.trim() && type.group === "trigger") parseJson(n.config.sample);
    } catch (e) { add((e as Error).message); }
  }
  return issues;
}

/** Values a step offers to later ones, as far as they are known before it runs. */
export function offered(n: GraphNode): string[] {
  try {
    switch (n.type) {
      case "manual": case "webhook": { const s = parseJson(n.config.sample || "{}"); return ["trigger.body", ...(typeof s === "object" && s && !Array.isArray(s) ? Object.keys(s).map((k) => `trigger.body.${k}`) : [])]; }
      case "schedule": return ["trigger.date"];
      case "ai": { const f = parseAiFields(n.config.fields ?? ""); return f.length ? f.map((x) => `${n.key}.${x.name}`) : [`${n.key}.text`]; }
      case "agent": return [`${n.key}.text`, `${n.key}.waiting`];
      case "http": return [`${n.key}.body`, `${n.key}.status`];
      case "set": return parseValues(n.config.values ?? "").map(([k]) => `${n.key}.${k}`);
      case "records": return [`${n.key}.list`];
      case "each": return ["item", `${n.key}.count`];
      default: return [];
    }
  } catch { return []; }
}

/* ── Schedule ─────────────────────────────────────────────── */
function offset(at: number, zone: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(at)).map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!) - Math.floor(at / 1000) * 1000;
}
/** The next time a schedule is due, strictly after `from`. */
export function nextRun(config: Record<string, string>, from: Date, zone: string): Date {
  const now = from.getTime();
  if (config.every === "minutes") { const step = Math.max(5, Number(config.minutes) || 30) * 60_000; return new Date((Math.floor(now / step) + 1) * step); }
  const [hour = 8, minute = 0] = (config.time ?? "08:00").split(":").map(Number);
  const local = new Date(now + offset(now, zone));
  for (let i = 0; i < 63; i++) {
    const wall = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + i, hour, minute));
    if (config.every === "week" && (wall.getUTCDay() || 7) !== Number(config.weekday)) continue;
    if (config.every === "month" && wall.getUTCDate() !== Number(config.monthday)) continue;
    // Twice, because the offset can differ on the day the clocks change.
    let at = wall.getTime() - offset(wall.getTime(), zone);
    at = wall.getTime() - offset(at, zone);
    if (at > now) return new Date(at);
  }
  throw new Error("This schedule never runs.");
}
export function describeSchedule(c: Record<string, string>) {
  const day = stepType("schedule")!.fields.find((f) => f.id === "weekday")!.options!.find(([v]) => v === c.weekday)?.[1];
  return c.every === "minutes" ? `Every ${c.minutes} minutes` : c.every === "week" ? `Every ${day} at ${c.time}` : c.every === "month" ? `On day ${c.monthday} of the month at ${c.time}` : `Every day at ${c.time}`;
}
