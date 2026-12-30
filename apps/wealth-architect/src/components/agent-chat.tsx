"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AgentAction, AgentStep, AgentView } from "@/lib/agent";
import { stepType } from "@/lib/automation";
import { Md } from "./ui";

const STARTERS = [
  ["Plan my week", "Look at my open tasks, projects and study time. Tell me the three most important things for this week and add the tasks that are missing."],
  ["Find my first client", "Help me win one paying client for a lead follow-up service. Ask me which type of client I want, then create a project with an offer, a first message and a list of tasks."],
  ["Build an automation", "Build an automation for me: when someone fills in my contact form, the agent prepares a reply that I approve before it is sent. Tell me what is still missing."],
  ["Write an email", "Write an email for me. Ask me who it is for and what it should achieve."],
  ["Check my automations", "Check my automations. Which ones failed or are not finished, and what do I need to do?"],
] as const;
const STATUS = { pending: "Waiting for you", approved: "Approved", running: "Working", done: "Done", failed: "Failed", declined: "Not done" } as const;
const LABELS: Record<string, string> = { to: "To", subject: "Subject", text: "Text", reason: "Reason", date: "Date", kind: "Type", amount: "Amount", category: "Category", description: "Description", title: "Title", objective: "Objective", deadline: "Deadline", notes: "Notes", name: "Name", pillar: "Pillar", on: "Switch on" };

type Props = { initial: AgentView | null; ready: boolean; skills: { id: string; name: string }[]; chosen: string };

/** Starts afresh when another conversation is opened, but not when a new one gets its address: that would lose what is being typed. */
export function AgentChat(props: Props) {
  const params = useSearchParams();
  const now = params.get("thread") ?? `new-${params.get("skill") ?? ""}`;
  const [seen, setSeen] = useState(now);
  const [made, setMade] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  if (now !== seen) {
    setSeen(now); setMade(null);
    if (now !== made) setRound(round + 1);
  }
  return <Chat key={round} {...props} onCreated={setMade} />;
}

function Chat({ initial, ready, skills, chosen, onCreated }: Props & { onCreated: (id: string) => void }) {
  const router = useRouter();
  const [view, setView] = useState(initial);
  const [text, setText] = useState("");
  const [skill, setSkill] = useState(chosen);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const id = view?.id;
  const working = view?.status === "working";

  const load = useCallback(async (thread: string) => {
    const response = await fetch(`/api/agent/${thread}`);
    if (response.ok) { const next = (await response.json()) as AgentView; setView(next); return next; }
    throw new Error();
  }, []);
  // Follow the work until it stops.
  useEffect(() => {
    if (!working || !id) return;
    let on = true;
    const timer = setInterval(() => { load(id).then((v) => { if (on) { setError(null); if (v.status !== "working") router.refresh(); } }, () => { if (on) setError("The server could not be reached. Trying again…"); }); }, 1000);
    return () => { on = false; clearInterval(timer); };
  }, [working, id, load, router]);
  const amount = view?.items.length ?? 0, first = useRef(amount);
  useEffect(() => { if (amount > first.current) end.current?.scrollIntoView({ block: "nearest" }); }, [amount]);

  async function request(url: string, method: string, body?: object) {
    setSending(true); setError(null);
    try {
      const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
      const result = (await response.json().catch(() => ({}))) as { id?: string; error?: string };
      if (!response.ok) { setError(result.error ?? "This did not work. Try again."); return null; }
      const thread = result.id ?? id!;
      if (!id) onCreated(thread);
      if (!id) window.history.replaceState(null, "", `/agent?thread=${thread}`);
      const next = await load(thread);
      // The list of conversations and their states comes from the server.
      if (!id || next.status !== "working") router.refresh();
      return result;
    } catch { setError("The server could not be reached. Try again."); return null; } finally { setSending(false); }
  }
  const send = async () => { const message = text.trim(); if (message && !blocked && (await request("/api/agent", "POST", { threadId: id ?? null, message, skill: skill || null }))) { setText(""); setSkill(""); } };
  const blocked = sending || working || view?.status === "waiting" || !ready;

  return (
    <div>
      {!view && !chosen && <div className="mb-5 flex flex-wrap gap-2">{STARTERS.map(([label, prompt]) => <button key={label} type="button" className="btn" onClick={() => { setText(prompt); box.current?.focus(); }}>{label}</button>)}</div>}
      <ol className="space-y-5">
        {view?.items.map((item, i) => (
          <li key={i}>
            {item.kind === "action" ? <Action action={item.action} busy={sending} decide={(approve, note) => void request(`/api/agent/actions/${item.action.id}`, "POST", { approve, note })} />
              : item.kind === "user" ? <><p className="mb-1.5 text-sm font-medium text-soft">You</p><p className="max-w-[68ch] rounded-panel bg-raised px-4 py-3 whitespace-pre-wrap [overflow-wrap:anywhere]">{item.text}</p></>
              : <><p className="mb-1.5 text-sm font-medium text-soft">Agent</p><Md>{item.text}</Md></>}
          </li>
        ))}
      </ol>
      <p role="status" className={`text-sm text-soft ${working || view?.status === "waiting" ? "mt-5" : "sr-only"}`}>{working ? "The agent is working…" : view?.status === "waiting" ? "The agent continues once you have decided." : view ? "The agent has finished." : ""}</p>
      {(error || view?.status === "failed") && <div role="alert" className="mt-4 flex flex-wrap items-center gap-3 text-sm text-bad"><span>{error ?? view?.error}</span>{!error && ready && <button type="button" className="btn" disabled={sending} onClick={() => void request("/api/agent", "POST", { threadId: id, message: "" })}>Try again</button>}</div>}
      <div ref={end} />
      <form className="mt-6 rounded-panel border border-edge bg-panel p-3" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <label htmlFor="message" className="sr-only">Message to the agent</label>
        <textarea ref={box} id="message" rows={4} maxLength={30000} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void send(); } }} placeholder="What should the agent do?" className="w-full resize-y bg-transparent p-1 outline-none placeholder:text-soft/70" />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <label className="flex min-w-0 items-center gap-2 text-sm text-soft">Skill
            <select aria-label="Skill" className="field max-w-64 py-1.5" value={skill} onChange={(e) => setSkill(e.target.value)}><option value="">Agent decides</option>{skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          </label>
          {working ? <button type="button" className="btn" disabled={sending} onClick={() => void request(`/api/agent/${id}`, "DELETE")}>Stop</button> : <button className="btn btn-main" disabled={blocked || !text.trim()}>Send</button>}</div>
      </form>
    </div>
  );
}

function Action({ action: a, busy, decide }: { action: AgentAction; busy: boolean; decide: (approve: boolean, note: string) => void }) {
  const [note, setNote] = useState("");
  const link = typeof a.input.automation_id === "string" ? <a className="link" href={`/automations/${a.input.automation_id}`} target="_blank" rel="noreferrer">Open the automation</a> : null;
  if (a.status !== "pending") return (
    <details className="max-w-[72ch] rounded-panel border border-line px-4 py-2.5 text-sm">
      <summary className="[overflow-wrap:anywhere]"><span className={`font-medium ${a.status === "done" ? "text-good" : a.status === "failed" ? "text-bad" : "text-soft"}`}>{STATUS[a.status]}</span> {a.summary}</summary>
      <div className="mt-3 space-y-3"><Details input={a.input} />{a.result && <pre className="max-h-56 overflow-auto rounded-[4px] bg-navy p-3 text-xs whitespace-pre-wrap [overflow-wrap:anywhere]">{a.result}</pre>}</div>
    </details>
  );
  return (
    <section aria-label={a.summary} className="max-w-[72ch] rounded-panel border border-warn/70 bg-panel p-4">
      <p className="text-sm font-medium text-warn">Needs your approval</p>
      <h3 className="mt-1 font-semibold [overflow-wrap:anywhere]">{a.summary}</h3>
      <div className="mt-3 space-y-3 text-sm"><Details input={a.input} />{link}</div>
      <label className="mt-4 block text-sm font-medium">What should be different? <span className="font-normal text-soft">(only if you decline)</span><input className="field mt-1.5" value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} /></label>
      <div className="mt-3 flex gap-2"><button type="button" className="btn btn-main" disabled={busy || Boolean(note.trim())} onClick={() => decide(true, "")}>Approve</button><button type="button" className="btn" disabled={busy} onClick={() => decide(false, note)}>Decline</button></div>
    </section>
  );
}

function Details({ input }: { input: Record<string, unknown> }) {
  // The database does not keep the order of fields, so they are shown in the order of the labels.
  const order = Object.keys(LABELS), place = (k: string) => (order.includes(k) ? order.indexOf(k) : order.length);
  const rows = Object.entries(input).filter(([k, v]) => !k.endsWith("_id") && v !== null && v !== "").sort(([a], [b]) => place(a) - place(b));
  if (!rows.length) return null;
  return (
    <dl className="space-y-2.5">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt className="text-xs text-soft">{k === "steps" ? "Steps" : k === "tasks" ? "Tasks" : (LABELS[k] ?? k.replaceAll("_", " "))}</dt>
          <dd className="whitespace-pre-wrap [overflow-wrap:anywhere]">
            {k === "steps" && Array.isArray(v) ? <ol className="list-decimal space-y-2 pl-5">{(v as AgentStep[]).map((s) => <li key={s.key}>{s.name} <span className="text-soft">({stepType(s.type)?.name ?? s.type}{s.after?.length ? `, after ${s.after.map((x) => (x.path === "next" ? x.step : `${x.step}: ${x.path}`)).join(" and ")}` : ""})</span>{Object.entries(s.config ?? {}).map(([f, value]) => value && <span key={f} className="block text-xs text-soft">{stepType(s.type)?.fields.find((x) => x.id === f)?.label ?? f}: {value}</span>)}</li>)}</ol>
              : k === "tasks" && Array.isArray(v) ? <ul className="list-disc pl-5">{(v as { title: string }[]).map((t, i) => <li key={i}>{t.title}</li>)}</ul>
              : typeof v === "boolean" ? (v ? "Yes" : "No") : typeof v === "object" ? JSON.stringify(v, null, 1) : String(v)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
