import { Chart } from "./chart";
import { TableScroll } from "./ui";
import { funnel, paybackMonths, pricing, projectRevenue, unitEconomics } from "@/lib/business";
import { money, number, percent } from "@/lib/format";

type Data = Record<string, string>;
const n = (d: Data, key: string) => Number(d[key]) || 0;
const Row = ({ label, children }: { label: string; children: React.ReactNode }) => <div className="flex justify-between gap-4 border-b border-line/60 py-2 last:border-0"><dt className="text-soft">{label}</dt><dd className="text-right font-medium">{children}</dd></div>;

/** Calculated results for the document types that contain numbers. */
export function DocResults({ kind, data, currency }: { kind: string; data: Data; currency: string }) {
  if (kind === "niche") {
    const total = ["pain", "money", "reach", "competition", "advantage"].reduce((s, k) => s + n(data, k), 0);
    return <p className="text-sm"><strong className="text-xl">{total}</strong> of 25 points. A score is only as good as the evidence behind it.</p>;
  }
  if (kind === "pricing") {
    const p = pricing({ hours: n(data, "hours"), hourlyCost: n(data, "hourlyCost"), otherCosts: n(data, "otherCosts"), monthlyValue: n(data, "monthlyValue"), margin: n(data, "margin") });
    const middle = (p.valueLow + p.valueHigh) / 2;
    const payback = paybackMonths(middle, n(data, "monthlyValue"));
    return (
      <>
        <dl className="text-sm">
          <Row label="Your cost">{money(p.cost, currency)}</Row>
          <Row label="Lowest price for your margin">{p.floor === null ? "Not possible" : money(p.floor, currency)}</Row>
          {p.yearlyValue > 0 && <><Row label="Value to the customer in a year">{money(p.yearlyValue, currency)}</Row><Row label="Value-based range (10–25% of a year)">{money(p.valueLow, currency)} to {money(p.valueHigh, currency)}</Row>{payback !== null && <Row label="Customer recovers the middle price in">{number(payback, 1)} months</Row>}</>}
        </dl>
        {p.floor !== null && p.yearlyValue > 0 && <p className="mt-3 text-sm text-soft">{p.floor > p.valueHigh ? "Your cost-based price is above the value range. Reduce the scope, or find customers with a larger problem." : "The value range covers your cost-based price, so there is room for a price that suits both sides."}</p>}
      </>
    );
  }
  if (kind === "funnel") {
    const stages = [1, 2, 3, 4, 5].filter((i) => data[`name${i}`] && data[`count${i}`]).map((i) => ({ name: data[`name${i}`]!, count: n(data, `count${i}`) }));
    if (stages.length < 2) return <p className="text-sm text-soft">Name at least two steps and enter their numbers to see the conversion.</p>;
    const f = funnel(stages, n(data, "spend"), n(data, "orderValue"));
    const max = Math.max(...stages.map((s) => s.count), 1);
    return (
      <>
        <ol className="space-y-3 text-sm">
          {f.steps.map((s, i) => (
            <li key={i}>
              <div className="flex justify-between gap-4"><span className="font-medium">{s.name}</span><span>{number(s.count)}{s.fromPrevious !== null && <span className="text-soft"> ({percent(s.fromPrevious, 1)} of the step before)</span>}</span></div>
              <div className="mt-1 h-3 rounded-r-[3px] bg-[#338ced]" style={{ width: `${Math.max(0.5, (s.count / max) * 100)}%` }} />
            </li>
          ))}
        </ol>
        <dl className="mt-4 text-sm">
          {f.weakest && <Row label="Lowest conversion">{f.weakest.name} ({percent(f.weakest.fromPrevious!, 1)})</Row>}
          <Row label="Cost per customer">{f.costPerCustomer === null ? "No customers yet" : money(f.costPerCustomer, currency)}</Row>
          <Row label="Revenue">{money(f.revenue, currency)}</Row><Row label="Revenue minus marketing">{money(f.result, currency)}</Row>
        </dl>
        <p className="mt-2 text-xs text-soft">Early steps always convert less. Compare each rate with your own earlier figures before you decide what to fix.</p>
      </>
    );
  }
  if (kind === "projection") {
    const input = { startCustomers: n(data, "startCustomers"), newPerMonth: n(data, "newPerMonth"), growth: n(data, "growth"), churn: n(data, "churn"), revenuePerCustomer: n(data, "revenuePerCustomer"), costPerCustomer: n(data, "costPerCustomer"), fixedCosts: n(data, "fixedCosts"), acquisitionCost: n(data, "acquisitionCost") };
    const rows = projectRevenue(input);
    const u = unitEconomics(input);
    const breakEven = rows.find((r) => r.profit >= 0);
    const last = rows.at(-1)!;
    return (
      <>
        <Chart label="Projected revenue and costs over 24 months" unit={{ kind: "money", currency }} data={rows.map((r) => ({ x: `Month ${r.month}`, revenue: r.revenue, costs: r.costs }))} series={[{ key: "revenue", name: "Revenue (projected)", color: "#338ced", dashed: true }, { key: "costs", name: "Costs (projected)", color: "#e76624", dashed: true }]} />
        <TableScroll>
          <dl className="mt-4 text-sm">
            <Row label="First profitable month">{breakEven ? `Month ${breakEven.month}` : "Not within 24 months"}</Row>
            <Row label="Customers after 24 months">{number(last.customers)}</Row>
            <Row label="Total profit after 24 months">{money(last.cumulative, currency)}</Row>
            <Row label="Lifetime value of a customer">{u.ltv === null ? "Needs a churn rate" : money(u.ltv, currency)}</Row>
            <Row label="Lifetime value / cost to win">{u.ltvToCac === null ? "Needs churn and cost" : number(u.ltvToCac, 1)}</Row>
            <Row label="Months to recover the cost to win">{u.payback === null ? "Never at this margin" : number(u.payback, 1)}</Row>
          </dl>
        </TableScroll>
        <p className="mt-2 text-xs text-soft">This is arithmetic on your assumptions, not a forecast.</p>
      </>
    );
  }
  return null;
}
