"use client";
import { useState } from "react";
import { CUSTOMERS, SOLUTIONS } from "@/content/business-tools";
import { ActionForm, Hidden, Submit } from "./form";
import type { ActionState } from "@/server/action";

type Idea = { customer: string; problem: string; solution: (typeof SOLUTIONS)[number] };
const pick = <T,>(items: readonly T[]) => items[Math.floor(Math.random() * items.length)]!;
function draw(customer: string, model: string): Idea[] {
  const customers = CUSTOMERS.filter((c) => !customer || c.name === customer);
  const solutions = SOLUTIONS.filter((s) => !model || s.model === model);
  const all = customers.flatMap((c) => c.problems.flatMap((problem) => solutions.map((solution) => ({ customer: c.name, problem, solution }))));
  const ideas: Idea[] = [];
  while (ideas.length < 3 && all.length) {
    const idea = pick(all);
    ideas.push(idea);
    // Three different problems, so the suggestions are worth comparing.
    for (let i = all.length - 1; i >= 0; i--) if (all[i]!.problem === idea.problem) all.splice(i, 1);
  }
  return ideas;
}

export function IdeaGenerator({ save }: { save: (state: ActionState, form: FormData) => Promise<ActionState> }) {
  const [customer, setCustomer] = useState("");
  const [model, setModel] = useState("");
  const [ideas, setIdeas] = useState<Idea[]>([]);
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end gap-3">
        <label className="text-sm font-medium">Customer<select className="field mt-1.5" value={customer} onChange={(e) => setCustomer(e.target.value)}><option value="">Any</option>{CUSTOMERS.map((c) => <option key={c.name}>{c.name}</option>)}</select></label>
        <label className="text-sm font-medium">Business model<select className="field mt-1.5" value={model} onChange={(e) => setModel(e.target.value)}><option value="">Any</option>{SOLUTIONS.map((s) => <option key={s.model}>{s.model}</option>)}</select></label>
        <button type="button" className="btn btn-main" onClick={() => setIdeas(draw(customer, model))}>{ideas.length ? "Show three others" : "Show three ideas"}</button>
      </div>
      <ul className="grid gap-4 lg:grid-cols-3" aria-live="polite">
        {ideas.map((i) => {
          const summary = `Customer: ${i.customer}\nProblem: ${i.problem}\nOffer: ${i.solution.offer}\nFirst test: ${i.solution.test}`;
          return (
            <li key={i.customer + i.problem + i.solution.model} className="flex flex-col rounded-panel border border-line bg-panel p-5">
              <p className="font-semibold">{i.customer}</p>
              <p className="text-soft">{i.problem}</p>
              <dl className="mt-4 mb-5 flex-1 space-y-3 text-sm"><div><dt className="text-soft">Offer</dt><dd>{i.solution.offer}.</dd></div><div><dt className="text-soft">First test</dt><dd>{i.solution.test}</dd></div></dl>
              <ActionForm action={save}><Hidden values={{ name: `${i.solution.model} for ${i.customer.toLowerCase()}`, model: i.solution.model, summary }} /><Submit className="btn">Work on this idea</Submit></ActionForm>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
