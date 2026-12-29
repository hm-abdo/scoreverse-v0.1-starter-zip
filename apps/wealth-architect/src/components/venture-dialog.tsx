import { BUSINESS_MODELS } from "@/content/business-tools";
import { VENTURE_STAGES, type ventures } from "@/db/schema";
import { createVenture, updateVenture } from "@/server/actions/business";
import { Area, FormDialog, Hidden, Input, Select } from "./form";

export function VentureDialog({ venture }: { venture?: typeof ventures.$inferSelect }) {
  const models = venture && !BUSINESS_MODELS.includes(venture.model) ? [venture.model, ...BUSINESS_MODELS] : BUSINESS_MODELS;
  return (
    <FormDialog button={venture ? "Edit" : "Add business"} className={venture ? "btn" : "btn btn-main"} title={venture ? "Edit business" : "Add a business or an idea"} action={venture ? updateVenture : createVenture}>
      {venture && <Hidden values={{ id: venture.id }} />}
      <Input label="Name" name="name" required defaultValue={venture?.name} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="Business model" name="model" defaultValue={venture?.model} options={models.map((m) => ({ value: m, label: m }))} />
        <Select label="Stage" name="stage" defaultValue={venture?.stage} options={VENTURE_STAGES.map((s) => ({ value: s, label: s[0]!.toUpperCase() + s.slice(1) }))} />
      </div>
      <Area label="Summary" name="summary" rows={5} defaultValue={venture?.summary} hint="Who has which problem, and what do you offer?" />
    </FormDialog>
  );
}
