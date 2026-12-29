import { KIND_LABELS, KINDS } from "@/lib/finance";
import { today } from "@/lib/dates";
import { date, money } from "@/lib/format";
import type { transactions } from "@/db/schema";
import { deleteTransaction, saveTransaction } from "@/server/actions/finance";
import { DeleteButton, FormDialog, Hidden, Input, Select } from "./form";
import { TableScroll } from "./ui";

type Transaction = typeof transactions.$inferSelect;
export type Links = { projects: { id: string; title: string }[]; ventures: { id: string; name: string }[] };

export function TransactionDialog({ entry, links, defaults = {}, className }: { entry?: Transaction; links: Links; defaults?: { projectId?: string; ventureId?: string }; className?: string }) {
  return (
    <FormDialog button={entry ? "Edit" : "Add entry"} title={entry ? "Edit entry" : "Add a real income or expense"} action={saveTransaction} submit="Save entry" className={className ?? (entry ? "btn btn-quiet" : "btn")}>
      {entry && <Hidden values={{ id: entry.id }} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="Type" name="kind" defaultValue={entry?.kind} options={KINDS.map((k) => ({ value: k, label: KIND_LABELS[k] }))} />
        <Input label="Amount" name="amount" type="number" min={0.01} required defaultValue={entry?.amount} />
        <Input label="Date" name="date" type="date" required defaultValue={entry?.date ?? today()} />
        <Input label="Category" name="category" maxLength={80} defaultValue={entry?.category} placeholder="Software, rent, client work" />
      </div>
      <Input label="Description" name="description" maxLength={300} defaultValue={entry?.description} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="Business" name="ventureId" defaultValue={entry?.ventureId ?? defaults.ventureId ?? ""} options={[{ value: "", label: "None" }, ...links.ventures.map((v) => ({ value: v.id, label: v.name }))]} />
        <Select label="Project" name="projectId" defaultValue={entry?.projectId ?? defaults.projectId ?? ""} options={[{ value: "", label: "None" }, ...links.projects.map((p) => ({ value: p.id, label: p.title }))]} />
      </div>
    </FormDialog>
  );
}

export function TransactionTable({ rows, currency, links }: { rows: Transaction[]; currency: string; links: Links }) {
  return (
    <TableScroll>
      <table className="table min-w-[40rem]">
        <thead><tr><th>Date</th><th>Entry</th><th>Type</th><th className="num">Amount</th><th>Source</th><th><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>
          {rows.map((t) => (
            <tr key={t.id}>
              <td className="whitespace-nowrap">{date(t.date)}</td>
              <td className="[overflow-wrap:anywhere]">{t.description || t.category || "No description"}{t.description && t.category && <span className="block text-xs text-soft">{t.category}</span>}</td>
              <td>{KIND_LABELS[t.kind]}</td>
              <td className="num font-medium">{money(t.amount, currency, 2)}</td>
              <td className="text-soft">{t.source === "csv" ? "CSV import" : "Manual"}</td>
              <td className="num"><TransactionDialog entry={t} links={links} /><DeleteButton action={deleteTransaction} values={{ id: t.id }} what={`the entry of ${date(t.date)}`} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableScroll>
  );
}
