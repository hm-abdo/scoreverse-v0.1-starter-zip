"use client";
import { createContext, startTransition, useActionState, useContext, useEffect, useId, useRef, useState } from "react";
import type { ActionState } from "@/server/action";

type FormAction = (state: ActionState, form: FormData) => Promise<ActionState>;
const Pending = createContext(false);

/** Runs a server action. Keeps what was typed when it fails; clears the form when it succeeds and `reset` is set. */
export function ActionForm({ action, children, className = "space-y-4", reset = false, onDone, quiet }: { action: FormAction; children: React.ReactNode; className?: string; reset?: boolean; onDone?: () => void; quiet?: boolean }) {
  const [state, run, pending] = useActionState(action, null);
  const form = useRef<HTMLFormElement>(null);
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  useEffect(() => {
    if (!state?.ok) return;
    if (reset) form.current?.reset();
    done.current?.();
  }, [state, reset]);
  return (
    <form
      ref={form}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        startTransition(() => run(data));
      }}
    >
      <Pending value={pending}>{children}</Pending>
      <div role="status" className={state && !(quiet && state.ok) ? `text-sm ${state.ok ? "text-good" : "text-bad"}` : "sr-only"}>{state?.message}</div>
    </form>
  );
}

export function Submit({ children, className = "btn btn-main", name, value }: { children: React.ReactNode; className?: string; name?: string; value?: string }) {
  const pending = useContext(Pending);
  return <button type="submit" name={name} value={value} disabled={pending} aria-busy={pending} className={className}>{children}</button>;
}

type Base = { label: string; name: string; hint?: string; className?: string };
function Wrap({ label, hint, className, id, children }: { label: string; hint?: string; className?: string; id: string; children: React.ReactNode }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>
      {children}
      {hint && <p id={`${id}-hint`} className="mt-1 text-xs text-soft">{hint}</p>}
    </div>
  );
}
export function Input({ label, name, hint, className, ...rest }: Base & Omit<React.InputHTMLAttributes<HTMLInputElement>, "name" | "className">) {
  const id = useId();
  return <Wrap {...{ label, hint, className, id }}><input id={id} name={name} className="field" aria-describedby={hint && `${id}-hint`} {...(rest.type === "number" && { step: "any", inputMode: "decimal" as const })} {...rest} /></Wrap>;
}
export function Area({ label, name, hint, className, rows = 3, ...rest }: Base & Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "name" | "className">) {
  const id = useId();
  return <Wrap {...{ label, hint, className, id }}><textarea id={id} name={name} rows={rows} className="field" aria-describedby={hint && `${id}-hint`} {...rest} /></Wrap>;
}
export function Select({ label, name, hint, className, options, ...rest }: Base & { options: { value: string; label: string }[] } & Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "name" | "className">) {
  const id = useId();
  return (
    <Wrap {...{ label, hint, className, id }}>
      <select id={id} name={name} className="field" aria-describedby={hint && `${id}-hint`} {...rest}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Wrap>
  );
}

/** A button that opens a form in a dialog and closes it once saved. */
export function FormDialog({ button, title, action, children, submit = "Save", className = "btn", wide }: { button: React.ReactNode; title: string; action: FormAction; children: React.ReactNode; submit?: string; className?: string; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const titleId = useId();
  useEffect(() => { if (open) ref.current?.showModal(); }, [open]);
  const close = () => ref.current?.close();
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>{button}</button>
      {open && (
        <dialog ref={ref} aria-labelledby={titleId} onClose={() => setOpen(false)} className={`m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] overflow-y-auto rounded-panel border border-edge bg-panel p-5 text-left font-normal whitespace-normal text-ink sm:p-6 ${wide ? "max-w-2xl" : "max-w-lg"}`}>
          <h2 id={titleId} className="mb-5 text-lg font-semibold">{title}</h2>
          <ActionForm action={action} onDone={close}>
            {children}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn" onClick={close}>Cancel</button>
              <Submit>{submit}</Submit>
            </div>
          </ActionForm>
        </dialog>
      )}
    </>
  );
}

/** Asks before deleting. `values` are sent as hidden fields. */
export function DeleteButton({ action, values, what, consequence = "This cannot be undone.", label = "Delete", className = "btn btn-quiet" }: { action: FormAction; values: Record<string, string>; what: string; consequence?: string; label?: string; className?: string }) {
  return (
    <FormDialog button={<>{label}<span className="sr-only"> {what}</span></>} className={className} title={`Delete ${what}?`} action={action} submit="Delete">
      <Hidden values={values} />
      <p className="text-sm text-soft">{consequence}</p>
    </FormDialog>
  );
}
export const Hidden = ({ values }: { values: Record<string, string> }) => <>{Object.entries(values).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}</>;

/** A checkbox that saves immediately. */
export function Check({ action, id, done, label, children }: { action: FormAction; id: string; done: boolean; label: string; children?: React.ReactNode }) {
  return (
    <ActionForm action={action} className="flex min-w-0 flex-1 items-start gap-3" quiet>
      <Hidden values={{ id, done: String(!done) }} />
      <CheckBox done={done} label={label} />
      <div className={`min-w-0 pt-0.5 [overflow-wrap:anywhere] ${done ? "text-soft line-through decoration-edge" : ""}`}>{children ?? label}</div>
    </ActionForm>
  );
}
function CheckBox({ done, label }: { done: boolean; label: string }) {
  const pending = useContext(Pending);
  const shown = pending ? !done : done;
  return (
    <button type="submit" role="checkbox" aria-checked={shown} aria-label={label} disabled={pending} className={`relative mt-0.5 grid size-5 shrink-0 place-items-center rounded-[3px] border after:absolute after:-inset-2 ${shown ? "border-emerald bg-emerald text-navy" : "border-edge hover:border-emerald"}`}>
      {shown && <svg viewBox="0 0 12 12" className="size-3" aria-hidden><path d="M2 6.5 5 9l5-6" fill="none" stroke="currentColor" strokeWidth="2" /></svg>}
    </button>
  );
}
