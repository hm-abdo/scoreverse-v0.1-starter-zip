import type { Metadata } from "next";
import Link from "next/link";
import { Chart } from "@/components/chart";
import { VentureDialog } from "@/components/venture-dialog";
import { Empty, Figure, Figures, PageHeader, Panel, TableScroll } from "@/components/ui";
import { lastMonths, today } from "@/lib/dates";
import { profit, totals } from "@/lib/finance";
import { money, percent } from "@/lib/format";
import { requireUser } from "@/server/auth";
import { getSettings, getTransactions, getVentures } from "@/server/data";

export const metadata: Metadata = { title: "Business lab" };

export default async function BusinessPage() {
  const user = await requireUser();
  const month = today().slice(0, 7);
  const months = lastMonths(month, 12);
  const [ventures, tx, settings] = await Promise.all([getVentures(user.id), getTransactions(user.id, `${months[0]}-01`), getSettings(user.id)]);
  const cur = settings.currency;
  const business = tx.filter((t) => (t.kind === "business_income" || t.kind === "business_expense") && t.date.slice(0, 7) <= month);
  const year = totals(business);
  const thisMonth = totals(business.filter((t) => t.date.startsWith(month)));
  const data = months.map((m) => { const t = totals(business.filter((x) => x.date.startsWith(m))); return { x: m, income: t.business_income, expense: t.business_expense }; });
  return (
    <>
      <PageHeader title="Business lab" intro="From idea to measured business: research, model, pricing, funnel and results in one place."><Link className="btn" href="/business/ideas">Generate ideas</Link><VentureDialog /></PageHeader>
      <Figures className="mb-6">
        <Figure label="Income this month" value={money(thisMonth.business_income, cur)} source="From your entries" />
        <Figure label="Profit this month" value={money(profit(thisMonth), cur)} tone={business.length ? (profit(thisMonth) >= 0 ? "good" : "bad") : undefined} source="Business income minus business expenses" />
        <Figure label="Profit, 12 months" value={money(profit(year), cur)} source={`Income ${money(year.business_income, cur)}`} />
        <Figure label="Margin, 12 months" value={year.business_income ? percent(profit(year) / year.business_income) : "No income yet"} source="Profit divided by income" />
      </Figures>
      <Panel title="Businesses and ideas" className="mb-5">
        {ventures.length ? (
          <TableScroll>
            <table className="table min-w-[36rem]">
              <thead><tr><th>Name</th><th>Model</th><th>Stage</th><th className="num">Income, 12 months</th><th className="num">Profit, 12 months</th></tr></thead>
              <tbody>{ventures.map((v) => { const t = totals(business.filter((x) => x.ventureId === v.id)); return <tr key={v.id}><td><Link className="link font-medium" href={`/business/${v.id}`}>{v.name}</Link></td><td>{v.model}</td><td className="capitalize">{v.stage}</td><td className="num">{money(t.business_income, cur)}</td><td className="num">{money(profit(t), cur)}</td></tr>; })}</tbody>
            </table>
          </TableScroll>
        ) : <Empty action={<Link className="btn" href="/business/ideas">Generate ideas</Link>}>No business yet. Add one you already have in mind, or start from a generated idea.</Empty>}
      </Panel>
      {business.length > 0 && <Panel title="Income and expenses by month"><Chart label="Business income and expenses by month" data={data} unit={{ kind: "money", currency: cur }} xFormat="month" series={[{ key: "income", name: "Business income", color: "#338ced", type: "bar" }, { key: "expense", name: "Business expenses", color: "#e76624", type: "bar" }]} /></Panel>}
    </>
  );
}
