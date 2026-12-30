"use client";
import "@xyflow/react/dist/style.css";
import { Background, BaseEdge, Controls, EdgeLabelRenderer, getBezierPath, Handle, Position, ReactFlow, ReactFlowProvider, useNodesInitialized, useReactFlow, type Connection, type EdgeProps, type Node, type NodeProps } from "@xyflow/react";
import { Bot, CalendarClock, CircleCheck, CircleX, Globe, Hand, ListTodo, Mail, NotebookText, Repeat, SlidersHorizontal, Sparkles, Split, Webhook } from "lucide-react";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { ancestors, check, defaults, describeSchedule, freshKey, isTrigger, offered, STEP_TYPES, stepType, structure, type Graph, type GraphNode, type StepField } from "@/lib/automation";
import { saveAutomation, switchAutomation } from "@/server/actions/automations";
import { RunStatus, RunSteps, type Run } from "./automation-status";
import { Panel } from "./ui";

const ICONS: Record<string, typeof Globe> = { manual: Hand, webhook: Webhook, schedule: CalendarClock, ai: Sparkles, agent: Bot, http: Globe, email: Mail, task: ListTodo, records: NotebookText, condition: Split, each: Repeat, set: SlidersHorizontal };
type View = { enabled: boolean; issues: Set<string | null>; results: Map<string, { status: "success" | "failed"; times: number }> };
const ViewContext = createContext<View>({ enabled: false, issues: new Set(), results: new Map() });
const EdgeContext = createContext<(id: string) => void>(() => {});
type StepNode = Node<{ step: GraphNode }, "step">;

function StepCard({ data, selected }: NodeProps<StepNode>) {
  const { step } = data;
  const { enabled, issues, results } = useContext(ViewContext);
  const type = stepType(step.type);
  const Icon = ICONS[step.type] ?? Globe;
  const outs = type?.outs ?? [];
  const result = results.get(step.id);
  return (
    <div className={`w-52 rounded-panel border bg-panel ${enabled ? "" : "border-dashed"} ${selected ? "border-emerald" : issues.has(step.id) ? "border-warn" : "border-edge"}`}>
      {!isTrigger(step) && <Handle type="target" position={Position.Left} />}
      <div className="flex items-start gap-2.5 p-3">
        <Icon className="mt-0.5 size-[18px] shrink-0 text-emerald" strokeWidth={1.75} aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-sm leading-snug font-medium [overflow-wrap:anywhere]">{step.name}</p>
          {(step.type === "schedule" || step.name !== type?.name) && <p className="mt-0.5 text-xs text-soft">{step.type === "schedule" ? describeSchedule(step.config) : type?.name}</p>}
        </div>
        {result && <span className={`flex items-center gap-1 text-xs ${result.status === "success" ? "text-good" : "text-bad"}`}>{result.times > 1 && result.times}{result.status === "success" ? <CircleCheck className="size-4" aria-label="Done" /> : <CircleX className="size-4" aria-label="Failed" />}</span>}
      </div>
      {outs.length > 1 ? (
        <div className="border-t border-line py-1 text-right text-xs text-soft">
          {outs.map(([id, label]) => <div key={id} className="relative px-3 py-1">{label}<Handle type="source" id={id} position={Position.Right} /></div>)}
        </div>
      ) : <Handle type="source" id="next" position={Position.Right} />}
    </div>
  );
}
function Link({ id, sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition, selected }: EdgeProps) {
  const remove = useContext(EdgeContext);
  const [path, x, y] = getBezierPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition });
  return (
    <>
      <BaseEdge id={id} path={path} interactionWidth={24} style={{ stroke: selected ? "var(--color-emerald)" : "var(--color-edge)", strokeWidth: 1.75 }} />
      {selected && <EdgeLabelRenderer><button type="button" className="btn nodrag nopan pointer-events-auto absolute min-h-8 bg-panel px-2 text-xs" style={{ zIndex: 1001, transform: `translate(-50%,-50%) translate(${x}px,${y}px)` }} onClick={() => remove(id)}>Remove link</button></EdgeLabelRenderer>}
    </>
  );
}
const nodeTypes = { step: StepCard };
const edgeTypes = { link: Link };
const READABLE = 0.75;
const edgeId = (e: Graph["edges"][number]) => `${e.from}:${e.out}>${e.to}`;

type Props = { id: string; name: string; graph: Graph; enabled: boolean; dailyLimit: number; address: string; runs: Run[]; lacking: Record<string, string>; secrets: string[] };
export function AutomationEditor(props: Props) { return <ReactFlowProvider><Editor {...props} /></ReactFlowProvider>; }

function Editor({ id, name: savedName, graph: savedGraph, enabled, dailyLimit, address, runs, lacking, secrets }: Props) {
  const router = useRouter();
  const flow = useReactFlow();
  const [graph, setGraph] = useState(savedGraph);
  const [name, setName] = useState(savedName);
  const [limit, setLimit] = useState(String(dailyLimit));
  const snapshot = (g: Graph, n: string, l: string) => JSON.stringify([g, n, l]);
  const [saved, setSaved] = useState(() => snapshot(savedGraph, savedName, String(dailyLimit)));
  const dirty = saved !== snapshot(graph, name, limit);
  const [selected, setSelected] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [run, setRun] = useState<Run | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const ready = useNodesInitialized();
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef({ graph, selected });
  useEffect(() => { latest.current = { graph, selected }; });
  // Show everything when it stays readable. Otherwise show the step just added, or the beginning.
  useEffect(() => {
    const area = box.current;
    if (!ready || !area) return;
    const { graph: g, selected: id } = latest.current;
    const b = flow.getNodesBounds(g.nodes.map((n) => n.id));
    const { clientWidth: w, clientHeight: h } = area;
    const step = g.nodes.find((n) => n.id === id);
    if (Math.min((w - 48) / b.width, (h - 48) / b.height) >= READABLE) void flow.fitView({ padding: "24px", maxZoom: 1 });
    else if (step) void flow.setCenter(step.x + 104, step.y + 40, { zoom: READABLE });
    else void flow.setViewport({ zoom: READABLE, x: 24 - b.x * READABLE, y: h / 2 - (b.y + b.height / 2) * READABLE });
  }, [ready, graph.nodes.length, flow]);

  const issues = useMemo(() => check(graph), [graph]);
  const step = graph.nodes.find((n) => n.id === selected) ?? null;
  const view = useMemo<View>(() => {
    const results: View["results"] = new Map();
    for (const s of run?.steps ?? []) results.set(s.nodeId, { status: s.status, times: (results.get(s.nodeId)?.times ?? 0) + 1 });
    return { enabled, issues: new Set(issues.map((i) => i.nodeId)), results };
  }, [enabled, issues, run]);

  // React Flow keeps measured sizes on its own node objects, so they are held beside the graph.
  const [sizes, setSizes] = useState<Record<string, { width: number; height: number }>>({});
  const nodes = useMemo<StepNode[]>(() => graph.nodes.map((n) => ({ id: n.id, type: "step", position: { x: n.x, y: n.y }, data: { step: n }, selected: n.id === selected, deletable: false, ariaLabel: n.name, ...(sizes[n.id] && { measured: sizes[n.id] }) })), [graph.nodes, selected, sizes]);
  const edges = useMemo(() => graph.edges.map((e) => ({ id: edgeId(e), source: e.from, sourceHandle: e.out, target: e.to, type: "link", selected: edgeId(e) === link })), [graph.edges, link]);

  const change = (nodeId: string, patch: Partial<GraphNode>) => setGraph((g) => ({ ...g, nodes: g.nodes.map((n) => (n.id === nodeId ? { ...n, ...patch } : n)) }));
  const removeEdge = useCallback((edge: string) => { setGraph((g) => ({ ...g, edges: g.edges.filter((e) => edgeId(e) !== edge) })); setLink(null); }, []);
  const linked = (c: Pick<Connection, "source" | "target" | "sourceHandle">): Graph => ({ ...graph, edges: [...graph.edges, { from: c.source, out: c.sourceHandle ?? "next", to: c.target }] });
  const allowed = (c: Pick<Connection, "source" | "target" | "sourceHandle">) => c.source !== c.target && !graph.edges.some((e) => e.from === c.source && e.to === c.target && e.out === (c.sourceHandle ?? "next")) && !structure(linked(c));

  function add(type: string, out: string | null) {
    const nodeId = `n${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
    const from = out ? step : null;
    const below = from ? graph.edges.filter((e) => e.from === from.id).length : 0;
    const lowest = Math.max(-140, ...graph.nodes.map((n) => n.y));
    const node: GraphNode = { id: nodeId, type, key: freshKey(graph, type), name: stepType(type)!.name, x: from ? from.x + 250 : 0, y: from ? from.y + below * 140 : lowest + 140, config: defaults(type) };
    setGraph({ nodes: [...graph.nodes, node], edges: from && out ? [...graph.edges, { from: from.id, out, to: nodeId }] : graph.edges });
    setSelected(nodeId);
  }
  function replaceStart(type: string) {
    if (!step) return;
    change(step.id, { type, name: stepType(type)!.name, config: defaults(type) });
  }
  function remove(node: GraphNode) {
    // Join what came before to what comes next when there is only one way to do it.
    const into = graph.edges.filter((e) => e.to === node.id), out = graph.edges.filter((e) => e.from === node.id);
    const joined = stepType(node.type)!.outs.length === 1 ? into.flatMap((a) => out.map((b) => ({ from: a.from, out: a.out, to: b.to }))) : [];
    const kept = graph.edges.filter((e) => e.from !== node.id && e.to !== node.id);
    const have = new Set(kept.map(edgeId));
    setGraph({ nodes: graph.nodes.filter((n) => n.id !== node.id), edges: [...kept, ...joined.filter((e) => !have.has(edgeId(e)))] });
    setSelected(null);
  }

  async function save(): Promise<boolean> {
    const form = new FormData();
    form.set("id", id); form.set("name", name); form.set("dailyLimit", limit); form.set("graph", JSON.stringify(graph));
    const now = snapshot(graph, name, limit);
    const result = await saveAutomation(null, form);
    setMessage(result && { ok: result.ok, text: result.message });
    if (result?.ok) setSaved(now);
    return Boolean(result?.ok);
  }
  async function work(task: () => Promise<void>) {
    setBusy(true); setMessage(null);
    try { await task(); } catch { setMessage({ ok: false, text: "The server could not be reached. Try again." }); } finally { if (alive.current) setBusy(false); }
  }
  const runNow = () => work(async () => {
    if (dirty && !(await save())) return;
    setRun(null); setSelected(null);
    const start = await fetch(`/api/automations/${id}/run`, { method: "POST" });
    const body = (await start.json()) as { run?: string; error?: string };
    if (!body.run) return setMessage({ ok: false, text: body.error ?? "The run could not start." });
    while (alive.current) {
      const response = await fetch(`/api/automations/runs/${body.run}`);
      if (!response.ok) return setMessage({ ok: false, text: "The run can no longer be followed." });
      const current = (await response.json()) as Run;
      setRun(current);
      if (current.status === "success" || current.status === "failed") { setMessage({ ok: current.status === "success", text: current.status === "success" ? "The run was successful." : "The run failed. Open the failed step to see why." }); break; }
      await new Promise((r) => setTimeout(r, 600));
    }
    router.refresh();
  });
  const toggle = () => work(async () => {
    if (!enabled && dirty && !(await save())) return;
    const form = new FormData(); form.set("id", id); form.set("enabled", String(!enabled));
    const result = await switchAutomation(null, form);
    setMessage(result && { ok: result.ok, text: result.message });
  });

  const shownRuns = run && !runs.some((r) => r.id === run.id) ? [run, ...runs] : runs;
  const lacks = [...new Set(graph.nodes.flatMap((n) => (lacking[n.type] ? [lacking[n.type]!] : [])))];
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div className="flex w-full items-end gap-3 sm:w-auto sm:flex-1">
          <label className="min-w-0 flex-1 text-sm font-medium sm:max-w-md">Name<input className="field mt-1.5" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} /></label>
          <label className="w-28 shrink-0 text-sm font-medium">Runs per day<input className="field mt-1.5" type="number" min={1} max={5000} value={limit} onChange={(e) => setLimit(e.target.value)} /></label>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn" disabled={busy || !dirty} onClick={() => void work(async () => { await save(); })}>{dirty ? "Save" : "Saved"}</button>
          <button type="button" className="btn" disabled={busy || issues.length > 0} onClick={() => void runNow()}>Run now</button>
          <button type="button" className={`btn ${enabled ? "" : "btn-main"}`} disabled={busy || (!enabled && issues.length > 0)} onClick={() => void toggle()}>{enabled ? "Switch off" : "Switch on"}</button>
        </div>
      </div>
      <p role="status" className={`mb-3 min-h-5 text-sm ${message ? (message.ok ? "text-good" : "text-bad") : "text-soft"}`}>{message?.text ?? (enabled ? "This automation is on." : "This automation is off. Run now carries out the steps for real, including emails.")}</p>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0">
          <div ref={box} className="h-[22rem] overflow-hidden rounded-panel border border-line bg-navy sm:h-[34rem]" aria-label="Automation steps" role="region">
            <ViewContext value={view}><EdgeContext value={removeEdge}>
              <ReactFlow
                nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} minZoom={0.25} maxZoom={1.5}
                deleteKeyCode={null} connectionRadius={36} preventScrolling={false} zoomOnScroll={false} panOnScroll={false}
                onNodesChange={(changes) => {
                  for (const c of changes) {
                    if (c.type === "position" && c.position) change(c.id, { x: Math.round(c.position.x), y: Math.round(c.position.y) });
                    if (c.type === "dimensions" && c.dimensions) { const d = c.dimensions; setSizes((s) => (s[c.id]?.width === d.width && s[c.id]?.height === d.height ? s : { ...s, [c.id]: d })); }
                    if (c.type === "select" && c.selected) { setSelected(c.id); setLink(null); }
                  }
                }}
                onNodeClick={(_, n) => { setSelected(n.id); setLink(null); }}
                onEdgeClick={(_, e) => { setLink(e.id); setSelected(null); }}
                onPaneClick={() => { setSelected(null); setLink(null); }}
                onConnect={(c) => { if (allowed(c)) setGraph(linked(c)); }}
                isValidConnection={(c) => allowed({ source: c.source, target: c.target, sourceHandle: c.sourceHandle ?? null })}
              >
                <Background color="var(--color-line)" gap={24} size={1.5} />
                <Controls showInteractive={false} fitViewOptions={{ padding: "24px", maxZoom: 1 }} />
              </ReactFlow>
            </EdgeContext></ViewContext>
          </div>
          {issues.length > 0 && (
            <div className="mt-4 text-sm"><p className="font-medium text-warn">Before you can run this</p><ul className="mt-1 list-disc space-y-1 pl-5">{issues.map((i, k) => <li key={k}>{i.nodeId ? <button type="button" className="link text-left" onClick={() => setSelected(i.nodeId)}>{i.text}</button> : i.text}</li>)}</ul></div>
          )}
          {lacks.length > 0 && <ul className="mt-4 space-y-1 text-sm text-warn">{lacks.map((l) => <li key={l}>{l}</li>)}</ul>}
        </div>
        {step ? (
          <StepPanel key={step.id} step={step} graph={graph} secrets={secrets} address={address} enabled={enabled} change={(patch) => change(step.id, patch)} remove={() => remove(step)} add={add} replaceStart={replaceStart} />
        ) : (
          <Panel title="Runs" note="The latest runs, with what every step returned.">
            {shownRuns.length ? (
              <ul className="divide-y divide-line">
                {shownRuns.map((r) => { const shown = r.id === run?.id ? run : r; return (
                  <li key={r.id} className="py-2.5 first:pt-0 last:pb-0"><details open={r.id === run?.id}><summary className="text-sm"><RunStatus status={shown.status} /> <span className="text-soft">{SOURCE(shown)}</span></summary><div className="mt-2 pl-3"><RunSteps run={shown} /></div></details></li>
                ); })}
              </ul>
            ) : <p className="text-sm text-soft">No runs yet. Select a step to set it up, or press Run now to try the automation.</p>}
            {!graph.nodes.some(isTrigger) && <AddMenu title="Add a start" types={STEP_TYPES.filter((t) => t.group === "trigger").map((t) => t.id)} onPick={(t) => add(t, null)} />}
          </Panel>
        )}
      </div>
    </div>
  );
}
const when = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const SOURCE = (r: Run) => <><span suppressHydrationWarning>{when.format(new Date(r.createdAt))}</span>, {{ manual: "by hand", webhook: "web request", schedule: "schedule" }[r.source]}</>;

function AddMenu({ title, types, onPick }: { title: string; types: string[]; onPick: (type: string) => void }) {
  return (
    <div className="mt-5 border-t border-line pt-4">
      <h3 className="mb-2 text-sm font-medium">{title}</h3>
      <ul className="grid grid-cols-2 gap-2">
        {types.map((t) => { const type = stepType(t)!; const Icon = ICONS[t]!; return <li key={t}><button type="button" title={type.about} className="btn w-full justify-start px-2.5 text-left text-[0.8125rem] leading-tight" onClick={() => onPick(t)}><Icon className="size-4 shrink-0 text-emerald" aria-hidden />{type.name}</button></li>; })}
      </ul>
    </div>
  );
}

function StepPanel({ step, graph, secrets, address, enabled, change, remove, add, replaceStart }: { step: GraphNode; graph: Graph; secrets: string[]; address: string; enabled: boolean; change: (patch: Partial<GraphNode>) => void; remove: () => void; add: (type: string, out: string) => void; replaceStart: (type: string) => void }) {
  const type = stepType(step.type)!;
  const start = isTrigger(step);
  const [out, setOut] = useState(type.outs[0]![0]);
  const [copied, setCopied] = useState(false);
  const active = useRef<{ field: string; element: HTMLInputElement | HTMLTextAreaElement } | null>(null);
  const values = useMemo(() => {
    const before = ancestors(graph)?.get(step.id) ?? new Set<string>();
    return [...graph.nodes.filter((n) => before.has(n.id)).flatMap(offered), "today", ...(step.type === "http" ? secrets.map((s) => `secret.${s}`) : [])];
  }, [graph, step.id, step.type, secrets]);
  const set = (field: string, value: string) => change({ config: { ...step.config, [field]: value } });
  function insert(value: string) {
    const target = active.current ?? null;
    const field = target?.field ?? type.fields.find((f) => !f.options && f.type !== "number" && f.type !== "time" && f.id !== "instructions")?.id;
    if (!field) return;
    const old = step.config[field] ?? "", at = target?.element.selectionStart ?? old.length, end = target?.element.selectionEnd ?? at;
    set(field, `${old.slice(0, at)}{{${value}}}${old.slice(end)}`);
  }
  const usable = type.fields.some((f) => !f.options && f.type !== "number" && f.type !== "time");
  return (
    <Panel title={type.name} note={type.about} action={start ? undefined : <button type="button" className="btn btn-quiet" onClick={remove}>Remove step</button>}>
      <div className="space-y-4">
        {start && <Field field={{ id: "type", label: "How it starts", type: "select", options: STEP_TYPES.filter((t) => t.group === "trigger").map((t) => [t.id, t.name]) }} value={step.type} onChange={replaceStart} />}
        <label className="block text-sm font-medium">Step name<input className="field mt-1.5" value={step.name} maxLength={80} onChange={(e) => change({ name: e.target.value })} /></label>
        {step.type === "webhook" && (
          <div className="text-sm"><p className="font-medium">Address</p><p className="mt-1.5 rounded-[4px] bg-navy p-3 text-xs [overflow-wrap:anywhere]">{address}</p>
            <button type="button" className="btn mt-2" onClick={() => void navigator.clipboard.writeText(address).then(() => setCopied(true))}>{copied ? "Copied" : "Copy address"}</button>
            <p className="mt-2 text-xs text-soft">Send a POST request with JSON or form data. {enabled ? "It is listening now." : "It answers once the automation is switched on."} Anyone who knows this address can start it.</p></div>
        )}
        {type.fields.filter((f) => !f.show || f.show(step.config)).map((f) => <Field key={f.id} field={f} value={step.config[f.id] ?? ""} onChange={(v) => set(f.id, v)} onFocus={(element) => { active.current = f.id === "instructions" ? null : { field: f.id, element }; }} />)}
      </div>
      {!start && usable && values.length > 0 && (
        <div className="mt-5 border-t border-line pt-4"><h3 className="text-sm font-medium">Values from earlier steps</h3><p className="mt-0.5 mb-2 text-xs text-soft">Click in a field, then on a value to insert it.</p>
          <div className="flex flex-wrap gap-1.5">{values.map((v) => <button key={v} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => insert(v)} className="rounded-[3px] bg-raised px-2 py-1 text-xs [overflow-wrap:anywhere] hover:text-emerald">{v}</button>)}</div></div>
      )}
      {type.outs.length > 1 && <fieldset className="mt-5 flex gap-4 border-t border-line pt-4 text-sm"><legend className="sr-only">Path for the next step</legend>{type.outs.map(([o, label]) => <label key={o} className="flex items-center gap-2"><input type="radio" name="out" className="size-4 accent-emerald" checked={out === o} onChange={() => setOut(o)} />{label}</label>)}</fieldset>}
      <AddMenu title={type.outs.length > 1 ? `Add a step on the path "${type.outs.find(([o]) => o === out)![1]}"` : "Add the next step"} types={STEP_TYPES.filter((t) => t.group !== "trigger").map((t) => t.id)} onPick={(t) => add(t, out)} />
    </Panel>
  );
}

function Field({ field: f, value, onChange, onFocus }: { field: StepField; value: string; onChange: (v: string) => void; onFocus?: (e: HTMLInputElement | HTMLTextAreaElement) => void }) {
  const id = useId();
  const common = { id, value, className: "field", "aria-describedby": f.hint ? `${id}-hint` : undefined };
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{f.label}</label>
      {f.options ? <select {...common} onChange={(e) => onChange(e.target.value)}>{f.options.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select>
        : f.type === "area" ? <textarea {...common} rows={4} maxLength={20000} placeholder={f.placeholder} onChange={(e) => onChange(e.target.value)} onFocus={(e) => onFocus?.(e.currentTarget)} />
        : <input {...common} type={f.type ?? "text"} min={f.min} max={f.max} placeholder={f.placeholder} onChange={(e) => onChange(e.target.value)} onFocus={(e) => onFocus?.(e.currentTarget)} />}
      {f.hint && <p id={`${id}-hint`} className="mt-1 text-xs text-soft">{f.hint}</p>}
    </div>
  );
}
