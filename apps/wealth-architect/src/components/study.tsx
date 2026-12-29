import { PILLARS } from "@/content";
import { logStudy } from "@/server/actions/learning";
import { today } from "@/lib/dates";
import { FormDialog, Input, Select } from "./form";

export function LogStudy({ pillar, className }: { pillar?: string; className?: string }) {
  return (
    <FormDialog button="Log study time" title="Log study time" action={logStudy} submit="Log time" className={className ?? "btn"}>
      <Select label="Pillar" name="pillar" defaultValue={pillar} options={PILLARS.map((p) => ({ value: p.id, label: p.name }))} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Minutes" name="minutes" type="number" min={1} max={1440} step={1} required defaultValue={45} />
        <Input label="Date" name="date" type="date" required defaultValue={today()} max={today()} />
      </div>
      <Input label="What did you work on?" name="note" maxLength={300} />
    </FormDialog>
  );
}
