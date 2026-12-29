"use client";
import { useState } from "react";
import { projectIndependence } from "@/lib/finance";
import { money, number } from "@/lib/format";
import { Chart } from "./chart";

export function Independence({ start, saving, target, currency }: { start: number; saving: number; target: number; currency: string }) {
  const [monthly, setMonthly] = useState(Math.round(saving));
  const [rate, setRate] = useState(3);
  const p = projectIndependence(start, monthly, rate, target);
  const years = p.monthsToTarget === null ? null : p.monthsToTarget / 12;
  return (
    <div>
      <div className="mb-5 grid gap-5 sm:grid-cols-2">
        <label className="text-sm font-medium">Set aside each month ({currency})<input className="field mt-1.5" type="number" min={0} value={monthly} onChange={(e) => setMonthly(Math.max(0, Number(e.target.value) || 0))} /></label>
        <label className="text-sm font-medium">Yearly return after inflation: {rate}%<input className="mt-3 block w-full accent-emerald" type="range" min={0} max={8} step={0.5} value={rate} onChange={(e) => setRate(Number(e.target.value))} /></label>
      </div>
      <p className="mb-4" aria-live="polite">{years === null ? "With these assumptions the target is not reached within 60 years. Raising the monthly amount has the largest effect." : years === 0 ? "You have reached the target." : <>With these assumptions you reach {money(target, currency)} in about <strong>{number(years, 1)} years</strong>.</>}</p>
      {p.points.some((x) => x.value > 0) && <Chart label="Projected productive assets over ten years" unit={{ kind: "money", currency }} data={p.points.map((x) => ({ x: x.year === 0 ? "Now" : `Year ${x.year}`, value: x.value }))} series={[{ key: "value", name: "Projected value", color: "#338ced", dashed: true }]} height={200} />}
      <p className="mt-2 text-xs text-soft">A constant return is an assumption. Real returns change every year and can be negative.</p>
    </div>
  );
}
