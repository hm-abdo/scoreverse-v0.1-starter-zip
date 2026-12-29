import type { getGoals } from "@/server/data";
import { deleteGoal, saveGoal } from "@/server/actions/account";
import { date, money, percent } from "@/lib/format";
import { DeleteButton, FormDialog, Hidden, Input, Select } from "./form";
import { Meter } from "./ui";

type Goal = Awaited<ReturnType<typeof getGoals>>[number];
const METRICS = [
  { value: "net_worth", label: "Net worth" },
  { value: "business_revenue_month", label: "Business income this month" },
  { value: "invested_assets", label: "Invested assets" },
  { value: "manual", label: "A value I update myself" },
];
export const goalSource = (g: Goal) => (g.metric === "manual" ? "Updated by you" : `From your records: ${METRICS.find((m) => m.value === g.metric)!.label.toLowerCase()}`);

export function GoalDialog({ goal, className }: { goal?: Goal; className?: string }) {
  return (
    <FormDialog button={goal ? "Edit" : "Add goal"} title={goal ? "Edit goal" : "Add a financial goal"} action={saveGoal} submit="Save goal" className={className ?? (goal ? "btn btn-quiet" : "btn")}>
      {goal && <Hidden values={{ id: goal.id }} />}
      <Input label="Goal" name="title" required defaultValue={goal?.title} placeholder="Six months of expenses in reserve" />
      <Select label="Measured by" name="metric" options={METRICS} defaultValue={goal?.metric ?? "net_worth"} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Target" name="target" type="number" min={0} required defaultValue={goal?.target} />
        <Input label="Current value" name="current" type="number" min={0} defaultValue={goal?.current ?? 0} hint="Only used when you update it yourself." />
      </div>
      <Input label="Deadline" name="deadline" type="date" defaultValue={goal?.deadline ?? ""} />
    </FormDialog>
  );
}

export function GoalList({ goals, currency, editable }: { goals: Goal[]; currency: string; editable?: boolean }) {
  return (
    <ul className="space-y-5">
      {goals.map((g) => (
        <li key={g.id}>
          <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
            <p className="font-medium">{g.title}</p>
            <p>{money(g.value, currency)} <span className="text-soft">of {money(g.target, currency)} ({percent(Math.max(0, g.value / g.target))})</span></p>
          </div>
          <Meter value={g.value / g.target} label={g.title} />
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-soft">
            <span>{goalSource(g)}{g.deadline && `. Deadline ${date(g.deadline)}`}</span>
            {editable && <span className="flex"><GoalDialog goal={g} /><DeleteButton action={deleteGoal} values={{ id: g.id }} what={`"${g.title}"`} /></span>}
          </div>
        </li>
      ))}
    </ul>
  );
}
