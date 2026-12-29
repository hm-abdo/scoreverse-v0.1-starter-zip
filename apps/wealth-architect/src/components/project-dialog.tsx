import { PILLARS } from "@/content";
import { createProject } from "@/server/actions/projects";
import { Area, FormDialog, Input, Select } from "./form";

export const NewProject = () => (
  <FormDialog button="New project" className="btn btn-main" title="New project" action={createProject} submit="Create project">
    <Input label="Title" name="title" required maxLength={200} />
    <Area label="Objective" name="objective" required hint="What will be true when it is finished? Make it measurable." />
    <div className="grid gap-4 sm:grid-cols-2">
      <Select label="Pillar" name="pillar" options={PILLARS.map((p) => ({ value: p.id, label: p.name }))} />
      <Input label="Deadline" name="deadline" type="date" />
    </div>
  </FormDialog>
);
