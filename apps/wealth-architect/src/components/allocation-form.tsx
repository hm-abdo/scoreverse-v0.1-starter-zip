"use client";
import { useState } from "react";
import { saveAllocation } from "@/server/actions/account";
import { ActionForm, Input, Submit } from "./form";

export function AllocationForm({ pillars, weeklyHours }: { pillars: { id: string; name: string; color: string; share: number }[]; weeklyHours: number }) {
  const [shares, setShares] = useState<Record<string, number>>(Object.fromEntries(pillars.map((p) => [p.id, p.share])));
  const total = Object.values(shares).reduce((a, b) => a + b, 0);
  return (
    <ActionForm action={saveAllocation}>
      {pillars.map((p) => (
        <div key={p.id} className="grid grid-cols-[1fr_5.5rem] items-center gap-x-4 gap-y-1 text-sm">
          <label htmlFor={`share-${p.id}`} className="font-medium">{p.name}</label>
          <span className="flex items-center gap-1.5"><input id={`share-${p.id}`} name={p.id} type="number" min={0} max={100} step={1} required value={shares[p.id]} onChange={(e) => setShares({ ...shares, [p.id]: Number(e.target.value) })} className="field text-right" />%</span>
          <span className="col-span-2 h-1.5 overflow-hidden rounded-full bg-raised"><span className="block h-full rounded-full" style={{ width: `${Math.min(100, Math.max(0, shares[p.id] ?? 0))}%`, background: p.color }} /></span>
        </div>
      ))}
      <p className={`text-sm font-medium ${total === 100 ? "text-good" : "text-warn"}`} aria-live="polite">Total {total}%{total !== 100 && `. ${total < 100 ? `Add ${100 - total}` : `Remove ${total - 100}`} points to reach 100%.`}</p>
      <Input label="Study hours per week" name="weeklyHours" type="number" min={0.5} max={100} required defaultValue={weeklyHours} className="max-w-48" />
      <Submit>Save learning plan</Submit>
    </ActionForm>
  );
}
