"use client";
import { Area, Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import * as fmt from "@/lib/format";

export type Unit = { kind: "money"; currency: string } | { kind: "percent" } | { kind: "hours" } | { kind: "number" } | { kind: "price"; currency: string };
export type Series = { key: string; name: string; color: string; type?: "line" | "bar" | "area"; dashed?: boolean };
type Row = { x: string } & Record<string, string | number | null>;

function full(v: number, u: Unit) {
  if (u.kind === "money") return fmt.money(v, u.currency);
  if (u.kind === "price") return `${fmt.price(v)} ${u.currency}`;
  if (u.kind === "percent") return fmt.percent(v, 1);
  if (u.kind === "hours") return `${fmt.number(v, 1)} h`;
  return fmt.number(v, 1);
}
const tick = (v: number, u: Unit) => (u.kind === "percent" ? fmt.percent(v) : fmt.compact(v));

/** One chart for the whole app: a shared axis, a tooltip, a legend for two or more series and a table of the same data. */
export function Chart({ data, series, unit, label, height = 240, stacked, xFormat = "none", zeroBased = true }: { data: Row[]; series: Series[]; unit: Unit; label: string; height?: number; stacked?: boolean; xFormat?: "none" | "date" | "month"; zeroBased?: boolean }) {
  const showX = (x: string) => (xFormat === "date" ? fmt.date(x) : xFormat === "month" ? fmt.month(x) : x);
  const hasNegative = data.some((r) => series.some((s) => Number(r[s.key]) < 0));
  return (
    <figure>
      {series.length > 1 && (
        <figcaption className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-soft">
          {series.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-2">
              <svg width="16" height="8" aria-hidden>{s.type === "bar" ? <rect width="10" height="8" x="3" rx="1.5" fill={s.color} /> : <line x1="0" x2="16" y1="4" y2="4" stroke={s.color} strokeWidth="2.5" strokeDasharray={s.dashed ? "4 3" : undefined} />}</svg>
              {s.name}
            </span>
          ))}
        </figcaption>
      )}
      <div role="img" aria-label={`${label}. The same data is available as a table below.`} className="overflow-hidden [contain:inline-size]" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 600, height }}>
          <ComposedChart data={data} margin={{ top: 6, right: 8, bottom: 0, left: 0 }} barCategoryGap="16%" barGap={1} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="var(--color-line)" />
            <XAxis dataKey="x" tickFormatter={showX} tick={{ fill: "var(--color-soft)", fontSize: 12 }} tickLine={false} axisLine={{ stroke: "var(--color-line)" }} minTickGap={24} />
            <YAxis width={48} tickFormatter={(v: number) => tick(v, unit)} tick={{ fill: "var(--color-soft)", fontSize: 12 }} tickLine={false} axisLine={false} domain={zeroBased ? [hasNegative ? "auto" : 0, "auto"] : ["auto", "auto"]} />
            {hasNegative && <ReferenceLine y={0} stroke="var(--color-edge)" />}
            <Tooltip
              cursor={{ stroke: "var(--color-edge)", fill: "var(--color-raised)", fillOpacity: 0.5 }}
              isAnimationActive={false}
              content={({ active, payload, label: x }) =>
                active && payload?.length ? (
                  <div className="rounded-[4px] border border-edge bg-navy px-3 py-2 text-xs">
                    <p className="mb-1 text-soft">{showX(String(x))}</p>
                    {payload.map((p) => (
                      <p key={String(p.dataKey)} className="flex items-center justify-between gap-4">
                        <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: series.find((s) => s.key === p.dataKey)?.color }} />{p.name}</span>
                        <span className="font-medium">{full(Number(p.value), unit)}</span>
                      </p>
                    ))}
                  </div>
                ) : null
              }
            />
            {series.map((s, i) =>
              s.type === "bar" ? (
                <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} stackId={stacked ? "a" : undefined} radius={stacked && i < series.length - 1 ? 0 : [3, 3, 0, 0]} maxBarSize={28} stroke="var(--color-panel)" strokeWidth={stacked ? 1 : 0} isAnimationActive={false} />
              ) : s.type === "area" ? (
                <Area key={s.key} dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2} fill={s.color} fillOpacity={0.12} dot={data.length < 3} isAnimationActive={false} connectNulls />
              ) : (
                <Line key={s.key} dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2} strokeDasharray={s.dashed ? "5 4" : undefined} dot={data.length < 3} isAnimationActive={false} connectNulls />
              ),
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <details className="no-print mt-2 text-sm">
        <summary className="w-fit text-soft hover:text-ink">Show as table</summary>
        <div className="mt-2 max-h-64 overflow-auto">
          <table className="table">
            <thead><tr><th>{xFormat === "none" ? "Item" : "Date"}</th>{series.map((s) => <th key={s.key} className="num">{s.name}</th>)}</tr></thead>
            <tbody>{data.map((r) => <tr key={r.x}><td>{showX(r.x)}</td>{series.map((s) => <td key={s.key} className="num">{r[s.key] == null ? "–" : full(Number(r[s.key]), unit)}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
