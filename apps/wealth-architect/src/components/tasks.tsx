import { addTask, deleteTask, toggleTask } from "@/server/actions/projects";
import { date } from "@/lib/format";
import { ActionForm, Check, DeleteButton, Hidden, Input, Submit } from "./form";

type Task = { id: string; title: string; due: string | null; doneOn: string | null; project?: string | null };

export function TaskList({ tasks, today }: { tasks: Task[]; today: string }) {
  return (
    <ul className="divide-y divide-line/60">
      {tasks.map((t) => (
        <li key={t.id} className="flex items-start gap-2 py-2.5 text-sm">
          <Check action={toggleTask} id={t.id} done={Boolean(t.doneOn)} label={t.title}>
            {t.title}
            {(t.due || t.project) && (
              <span className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-soft">
                {t.due && <span className={!t.doneOn && t.due < today ? "font-medium text-bad" : ""}>{!t.doneOn && t.due < today ? "Overdue, " : "Due "}{date(t.due)}</span>}
                {t.project && <span>{t.project}</span>}
              </span>
            )}
          </Check>
          <DeleteButton action={deleteTask} values={{ id: t.id }} what={`"${t.title}"`} />
        </li>
      ))}
    </ul>
  );
}

export function AddTask({ hidden = {}, label, withDate = true }: { hidden?: Record<string, string>; label: string; withDate?: boolean }) {
  return (
    <ActionForm action={addTask} reset quiet className="mt-3 flex flex-wrap items-end gap-2">
      <Hidden values={hidden} />
      <Input label={label} name="title" required maxLength={300} className="min-w-40 flex-1" />
      {withDate && <Input label="Due" name="due" type="date" className="w-36" />}
      <Submit className="btn">Add</Submit>
    </ActionForm>
  );
}
