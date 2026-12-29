"use client";
import { useMemo, useState } from "react";
import { detectDecimal, parseCsv, parseDay, parseNumber, type DecimalMark } from "@/lib/csv";
import { KIND_LABELS, KINDS, type TransactionKind } from "@/lib/finance";
import type { ActionState } from "@/server/action";
import { ActionForm, FormDialog, Hidden, Input, Submit } from "./form";

type FormAction = (state: ActionState, form: FormData) => Promise<ActionState>;
type Table = { headers: string[]; rows: string[][] };

const find = (headers: string[], words: string[]) => headers.findIndex((h) => words.some((w) => h.toLowerCase().includes(w)));
async function read(file: File): Promise<Table | string> {
  if (file.size > 1_500_000) return "This file is too large. Split it into files of up to 1.5 MB.";
  const bytes = await file.arrayBuffer();
  let text: string;
  // Older Excel exports are not UTF-8; reading them as Windows-1252 keeps French accents.
  try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { text = new TextDecoder("windows-1252").decode(bytes); }
  const [headers, ...rows] = parseCsv(text);
  if (!headers || headers.length < 2 || !rows.length) return "This file needs a header line and at least one row, with columns separated by commas, semicolons or tabs.";
  return { headers, rows };
}

function Picker({ onTable }: { onTable: (t: Table | null) => void }) {
  const [error, setError] = useState("");
  return (
    <div>
      <label className="text-sm font-medium">CSV file
        <input type="file" accept=".csv,.txt,text/csv" className="mt-1.5 block w-full text-sm text-soft file:mr-3 file:min-h-10 file:cursor-pointer file:rounded-[4px] file:border file:border-solid file:border-edge file:bg-transparent file:px-3.5 file:text-sm file:font-medium file:text-ink"
          onChange={async (e) => { const file = e.target.files?.[0]; if (!file) return onTable(null); const r = await read(file); setError(typeof r === "string" ? r : ""); onTable(typeof r === "string" ? null : r); }} />
      </label>
      {error && <p role="alert" className="mt-1 text-sm text-bad">{error}</p>}
    </div>
  );
}
function Column({ label, headers, value, onChange, optional }: { label: string; headers: string[]; value: number; onChange: (n: number) => void; optional?: string }) {
  return <label className="text-sm font-medium">{label}<select className="field mt-1.5" value={value} onChange={(e) => onChange(Number(e.target.value))}>{(optional || value < 0) && <option value={-1}>{optional ?? "Choose a column"}</option>}{headers.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}</select></label>;
}
function Decimal({ value, onChange }: { value: DecimalMark; onChange: (d: DecimalMark) => void }) {
  return <label className="text-sm font-medium">Numbers look like<select className="field mt-1.5" value={value} onChange={(e) => onChange(e.target.value as DecimalMark)}><option value=".">1,234.56</option><option value=",">1 234,56</option></select></label>;
}

const KIND_WORDS = new Map<string, TransactionKind>(KINDS.flatMap((k) => [[k, k], [KIND_LABELS[k].toLowerCase(), k]] as const));

export function TransactionImport({ action }: { action: FormAction }) {
  const [table, setTable] = useState<Table | null>(null);
  const [cols, setCols] = useState({ date: -1, amount: -1, description: -1, category: -1, kind: -1 });
  const [decimal, setDecimal] = useState<DecimalMark>(".");
  const [plus, setPlus] = useState<TransactionKind>("other_income");
  const [minus, setMinus] = useState<TransactionKind>("personal_expense");
  const load = (t: Table | null) => {
    setTable(t);
    if (!t) return;
    const amount = find(t.headers, ["amount", "montant", "value"]);
    setCols({ date: find(t.headers, ["date"]), amount, description: find(t.headers, ["description", "libell", "label", "detail"]), category: find(t.headers, ["categor", "catégor"]), kind: find(t.headers, ["type", "kind"]) });
    setDecimal(detectDecimal(t.rows.map((r) => r[amount] ?? "")));
  };
  const { good, bad } = useMemo(() => {
    const good: { date: string; kind: TransactionKind; category: string; description: string; amount: number }[] = [];
    const bad: { line: number; why: string }[] = [];
    if (table && cols.date >= 0 && cols.amount >= 0) table.rows.forEach((r, i) => {
      const date = parseDay(r[cols.date] ?? "");
      const amount = parseNumber(r[cols.amount] ?? "", decimal);
      const named = cols.kind >= 0 ? KIND_WORDS.get((r[cols.kind] ?? "").toLowerCase()) : undefined;
      if (!date) bad.push({ line: i + 2, why: `date "${r[cols.date] ?? ""}"` });
      else if (!amount || Math.abs(amount) < 0.005) bad.push({ line: i + 2, why: `amount "${r[cols.amount] ?? ""}"` });
      else good.push({ date, amount: Math.round(Math.abs(amount) * 100) / 100, kind: named ?? (amount > 0 ? plus : minus), category: (r[cols.category] ?? "").slice(0, 80), description: (r[cols.description] ?? "").slice(0, 300) });
    });
    return { good, bad };
  }, [table, cols, decimal, plus, minus]);
  const kinds = KINDS.map((k) => <option key={k} value={k}>{KIND_LABELS[k]}</option>);
  return (
    <div className="space-y-5">
      <Picker onTable={load} />
      {table && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Column label="Date" headers={table.headers} value={cols.date} onChange={(date) => setCols({ ...cols, date })} />
            <Column label="Amount" headers={table.headers} value={cols.amount} onChange={(amount) => setCols({ ...cols, amount })} />
            <Column label="Description" headers={table.headers} value={cols.description} onChange={(description) => setCols({ ...cols, description })} optional="Not in the file" />
            <Column label="Category" headers={table.headers} value={cols.category} onChange={(category) => setCols({ ...cols, category })} optional="Not in the file" />
            <Column label="Type" headers={table.headers} value={cols.kind} onChange={(kind) => setCols({ ...cols, kind })} optional="Decide by the sign" />
            <label className="text-sm font-medium">Positive amounts are<select className="field mt-1.5" value={plus} onChange={(e) => setPlus(e.target.value as TransactionKind)}>{kinds}</select></label>
            <label className="text-sm font-medium">Negative amounts are<select className="field mt-1.5" value={minus} onChange={(e) => setMinus(e.target.value as TransactionKind)}>{kinds}</select></label>
            <Decimal value={decimal} onChange={setDecimal} />
          </div>
          <Preview heads={["Date", "Type", "Description", "Amount"]} rows={good.slice(0, 5).map((r) => [r.date, KIND_LABELS[r.kind], r.description, r.amount.toFixed(2)])} count={good.length} bad={bad} />
          {good.length > 0 && <ActionForm action={action}><Hidden values={{ rows: JSON.stringify(good) }} /><Submit>Import {good.length} {good.length === 1 ? "entry" : "entries"}</Submit></ActionForm>}
        </>
      )}
      <p className="text-xs text-soft">Dates can be 2026-03-31 or 31/03/2026. Rows that already exist are skipped, so importing the same file twice is safe.</p>
    </div>
  );
}

function Preview({ heads, rows, count, bad }: { heads: string[]; rows: string[][]; count: number; bad: { line: number; why: string }[] }) {
  return (
    <div className="text-sm">
      <p className="mb-2 font-medium">{count} {count === 1 ? "row" : "rows"} ready{rows.length < count && `, first ${rows.length} shown`}</p>
      {rows.length > 0 && <div className="overflow-x-auto"><table className="table"><thead><tr>{heads.map((h, i) => <th key={h} className={i === heads.length - 1 ? "num" : ""}>{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={j === r.length - 1 ? "num" : ""}>{c}</td>)}</tr>)}</tbody></table></div>}
      {bad.length > 0 && <p className="mt-2 text-warn">{bad.length} {bad.length === 1 ? "row" : "rows"} will be left out: {bad.slice(0, 4).map((b) => `line ${b.line} (${b.why})`).join(", ")}{bad.length > 4 && " and others"}.</p>}
    </div>
  );
}

export function PriceImport({ action, assetId }: { action: FormAction; assetId: string }) {
  const [table, setTable] = useState<Table | null>(null);
  const [cols, setCols] = useState({ date: -1, close: -1 });
  const [decimal, setDecimal] = useState<DecimalMark>(".");
  const load = (t: Table | null) => {
    setTable(t);
    if (!t) return;
    const close = find(t.headers, ["close", "clôture", "cloture", "dernier", "cours", "price"]);
    setCols({ date: find(t.headers, ["date", "séance", "seance"]), close });
    setDecimal(detectDecimal(t.rows.map((r) => r[close] ?? "")));
  };
  const { good, bad } = useMemo(() => {
    const good: { date: string; close: number }[] = [];
    const bad: { line: number; why: string }[] = [];
    if (table && cols.date >= 0 && cols.close >= 0) table.rows.forEach((r, i) => {
      const date = parseDay(r[cols.date] ?? "");
      const close = parseNumber(r[cols.close] ?? "", decimal);
      if (!date) bad.push({ line: i + 2, why: `date "${r[cols.date] ?? ""}"` });
      else if (!close || close <= 0) bad.push({ line: i + 2, why: `price "${r[cols.close] ?? ""}"` });
      else good.push({ date, close });
    });
    return { good, bad };
  }, [table, cols, decimal]);
  return (
    <div>
      <FormDialog wide button="Import prices (CSV)" title="Import daily prices" action={action} submit={good.length ? `Import ${good.length} prices` : "Import"}>
        <Picker onTable={load} />
        {table && (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <Column label="Date" headers={table.headers} value={cols.date} onChange={(date) => setCols({ ...cols, date })} />
              <Column label="Closing price" headers={table.headers} value={cols.close} onChange={(close) => setCols({ ...cols, close })} />
              <Decimal value={decimal} onChange={setDecimal} />
            </div>
            <Preview heads={["Date", "Close"]} rows={good.slice(0, 5).map((r) => [r.date, String(r.close)])} count={good.length} bad={bad} />
          </>
        )}
        <Input label="Source" name="source" required maxLength={300} placeholder="casablanca-bourse.com, historical data, downloaded 3 Jan 2027" hint="Shown next to every chart that uses these prices." />
        <Hidden values={{ assetId, rows: JSON.stringify(good) }} />
      </FormDialog>
    </div>
  );
}
