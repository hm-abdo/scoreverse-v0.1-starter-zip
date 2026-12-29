"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

type Message = { role: "user" | "assistant"; content: string };
const STARTERS = [
  ["Explain a subject", "Explain this to me step by step, with an example from a Moroccan small business: "],
  ["Learning plan", "Make me a learning plan for the next four weeks, based on my progress and my weekly hours."],
  ["Give me an exercise", "Give me one practical exercise at my level on this subject: "],
  ["Evaluate my answer", "Evaluate my answer. Tell me what is good, what is wrong and what would improve it most.\n\nExercise:\n\nMy answer:\n"],
  ["Review my project", "Review the selected project. What is its biggest weakness, and what should I do next?"],
  ["Find my gaps", "Look at my quiz mistakes and progress. What are my most important knowledge gaps, and how do I close them?"],
  ["Business problem", "Help me solve this business problem. Ask me what you need to know first.\n\n"],
] as const;

export function MentorChat({ threadId: initialThread, initial, projects, draft }: { threadId: string | null; initial: Message[]; projects: { id: string; title: string }[]; draft: string }) {
  const router = useRouter();
  const [messages, setMessages] = useState(initial);
  const [threadId, setThreadId] = useState(initialThread);
  const [text, setText] = useState(draft);
  const [projectId, setProjectId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => { if (messages.length > initial.length) end.current?.scrollIntoView({ block: "end" }); }, [messages, initial.length]);

  async function send() {
    const message = text.trim();
    if (!message || busy) return;
    const before = messages;
    setBusy(true); setError(null); setText("");
    setMessages([...before, { role: "user", content: message }, { role: "assistant", content: "" }]);
    let answer = "";
    const undo = (reason: string) => { setMessages(before); setText(message); setError(reason); };
    try {
      abort.current = new AbortController();
      const response = await fetch("/api/mentor", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ threadId, projectId: projectId || null, message }), signal: abort.current.signal });
      if (!response.ok || !response.body) return undo(((await response.json().catch(() => null)) as { error?: string } | null)?.error ?? "The mentor could not answer. Try again.");
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      let finished = false;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop()!;
        for (const line of lines) {
          const event = JSON.parse(line) as { text?: string; error?: string; done?: boolean; threadId?: string | null };
          if (event.text) { answer += event.text; setMessages([...before, { role: "user", content: message }, { role: "assistant", content: answer }]); }
          if (event.error || event.done) {
            finished = true;
            if (event.threadId && !threadId) { setThreadId(event.threadId); window.history.replaceState(null, "", `/mentor?thread=${event.threadId}`); }
          }
          if (event.error) { if (answer) setError(event.error); else undo(event.error); }
        }
      }
      if (!finished) { if (answer) setError("The connection was lost before the answer was complete."); else undo("The connection was lost. Try again."); }
    } catch (e) {
      if (answer) setError(e instanceof DOMException && e.name === "AbortError" ? "Stopped." : "The connection was lost before the answer was complete.");
      else undo(e instanceof DOMException && e.name === "AbortError" ? "Stopped." : "The server could not be reached. Try again.");
    } finally {
      setBusy(false);
      router.refresh();
    }
  }

  return (
    <div>
      {messages.length === 0 && (
        <div className="mb-5 flex flex-wrap gap-2">
          {STARTERS.map(([label, prompt]) => <button key={label} type="button" className="btn" onClick={() => { setText(prompt); box.current?.focus(); }}>{label}</button>)}
        </div>
      )}
      <ol className="space-y-6" aria-live="off">
        {messages.map((m, i) => (
          <li key={i}>
            <p className="mb-1.5 text-sm font-medium text-soft">{m.role === "user" ? "You" : "Mentor"}</p>
            {m.role === "user" ? <p className="max-w-[68ch] rounded-panel bg-raised px-4 py-3 whitespace-pre-wrap [overflow-wrap:anywhere]">{m.content}</p>
              : m.content ? <div className="prose-md"><Markdown remarkPlugins={[remarkGfm]}>{m.content}</Markdown></div>
              : <p className="text-soft">Thinking…</p>}
          </li>
        ))}
      </ol>
      <p role="status" className="sr-only">{busy ? "The mentor is answering." : messages.length > initial.length ? "The answer is complete." : ""}</p>
      {error && <p role="alert" className="mt-4 text-sm text-bad">{error}</p>}
      <div ref={end} />
      <form className="mt-6 rounded-panel border border-edge bg-panel p-3" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <label htmlFor="message" className="sr-only">Message to the mentor</label>
        <textarea ref={box} id="message" rows={4} maxLength={30000} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void send(); } }} placeholder="Ask a question or paste your work" className="w-full resize-y bg-transparent p-1 outline-none placeholder:text-soft/70" />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <label className="flex min-w-0 items-center gap-2 text-sm text-soft">Project
            <select className="field max-w-52 py-1.5" value={projectId} onChange={(e) => setProjectId(e.target.value)}><option value="">None</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select>
          </label>
          {busy ? <button type="button" className="btn" onClick={() => abort.current?.abort()}>Stop</button> : <button className="btn btn-main" disabled={!text.trim()}>Send</button>}
        </div>
      </form>
    </div>
  );
}
