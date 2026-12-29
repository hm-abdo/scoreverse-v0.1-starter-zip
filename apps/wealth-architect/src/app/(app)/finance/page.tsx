import type { Metadata } from "next";
import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { Chart } from "@/components/chart";
import { TransactionImport } from "@/components/csv-import";
import { DeleteButton, FormDialog, Hidden, Input, Select } from "@/components/form";
import { GoalDialog, GoalList } from "@/components/goals";
import { TransactionDialog, TransactionTable } from "@/components/transactions";
import { Empty, Figure, Figures, Meter, PageHeader, Panel, TableScroll, Tabs } from "@/components/ui";
import { getDb } from "@/db";
import { balanceItems, monthlyTargets, netWorthHistory } from "@/db/schema";
import { addMonths, lastMonths, today } from "@/lib/dates";
import { ASSET_CATEGORIES, expenses, income, KIND_LABELS, KINDS, LIABILITY_CATEGORIES, profit, setAside, totals, unallocated } from "@/lib/finance";
import { date, money, month as fmtMonth, percent } from "@/lib/format";
import { deleteBalanceItem, importTransactions, saveBalanceItem, saveTargets } from "@/server/actions/finance";
import { requireUser } from "@/server/auth";
import { getBalance, getGoals, getProjects, getSettings, getTransactions, getVentures } from "@/server/data";

export const metadata: Metadata = { title: "Finances" };
const PAGE = 50;

function BalanceDialog({ item, type }: { item?: typeof balanceItems.$inferSelect; type: "asset" | "liability" }) {
  return (
    <FormDialog button={item ? "Update" : type === "asset" ? "Add asset" : "Add debt"} className={item ? "btn btn-quiet" : "btn"} title={`${item ? "Update" : "Add"} ${type === "asset" ? "an asset" : "a debt"}`} action={saveBalanceItem}>
      <Hidden values={{ type, ...(item && { id: item.id }) }} />
      <Input label="Name" name="name" required defaultValue={item?.name} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="Category" name="category" defaultValue={item?.category} options={(type === "asset" ? ASSET_CATEGORIES : LIABILITY_CATEGORIES).map((c) => ({ value: c, label: c }))} />
        <Input label={type === "asset" ? "Current value" : "Amount still owed"} name="value" type="number" min={0} required defaultValue={item?.value} />
        <Input label="Valued on" name="asOf" type="date" max={today()} required defaultValue={item?.asOf ?? today()} />
        <Input label="Source" name="source" required defaultValue={item?.source ?? "Entered manually"} hint="For example: bank statement of 30 June." />
      </div>
      {type === "asset" && <p className="text-xs text-soft">Enter real holdings only. Simulated portfolios stay in Investments and are never added here.</p>}
    </FormDialog>
  );
}

export default async function FinancePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const params = await searchParams;
  const view = ["entries", "balance", "import"].includes(params.view ?? "") ? params.view! : "month";
  const now = today().slice(0, 7);
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(params.month ?? "") ? params.month! : now;
  const db = await getDb();
  const [settings, all, projects, ventures, targets] = await Promise.all([getSettings(user.id), getTransactions(user.id), getProjects(user.id), getVentures(user.id), db.select().from(monthlyTargets).where(eq(monthlyTargets.userId, user.id))]);
  const cur = settings.currency;
  const links = { projects, ventures };
  const tabs = [{ id: "month", label: "Month", href: "/finance" }, { id: "entries", label: "All entries", href: "/finance?view=entries" }, { id: "balance", label: "Net worth and goals", href: "/finance?view=balance" }, { id: "import", label: "Import", href: "/finance?view=import" }];

  return (
    <>
      <PageHeader title="Finances" intro="Your real money. Every figure here was entered or imported by you.">
        <a className="btn" href="/api/export?what=transactions" download>Export CSV</a><TransactionDialog links={links} className="btn btn-main" />
      </PageHeader>
      <Tabs label="Finances" items={tabs} current={view} />
      {view === "month" && <Month />}
      {view === "entries" && <Entries />}
      {view === "balance" && <Balance />}
      {view === "import" && <Panel title="Import entries from a CSV file" note="Choose the columns, check the preview, then import."><TransactionImport action={importTransactions} /></Panel>}
    </>
  );

  function Month() {
    const rows = all.filter((t) => t.date.startsWith(month));
    const t = totals(rows);
    const goal = new Map(targets.map((x) => [x.kind, x.amount]));
    const chart = lastMonths(month, 12).map((m) => { const x = totals(all.filter((r) => r.date.startsWith(m))); return { x: m, income: income(x), expenses: expenses(x), aside: setAside(x) }; });
    const categories = new Map<string, number>();
    for (const r of rows) if (r.kind.endsWith("expense")) categories.set(r.category || "No category", (categories.get(r.category || "No category") ?? 0) + r.amount);
    return (
      <>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{fmtMonth(month, "long")}</h2>
          <div className="flex gap-2"><Link className="btn" href={`/finance?month=${addMonths(month, -1)}`}>Previous month</Link>{month < now && <Link className="btn" href={`/finance?month=${addMonths(month, 1)}`}>Next month</Link>}</div>
        </div>
        <Figures className="mb-5">
          <Figure label="Income" value={money(income(t), cur)} source={`Business ${money(t.business_income, cur)}`} />
          <Figure label="Expenses" value={money(expenses(t), cur)} source={`Personal ${money(t.personal_expense, cur)}`} />
          <Figure label="Saved and invested" value={money(setAside(t), cur)} source={income(t) ? `${percent(setAside(t) / income(t))} of income` : "No income entered"} />
          <Figure label="Left over" value={money(unallocated(t), cur)} tone={rows.length ? (unallocated(t) >= 0 ? "good" : "bad") : undefined} source={`Business profit ${money(profit(t), cur)}`} />
        </Figures>
        <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
          <Panel title="Twelve months">
            {all.length ? <Chart label="Income, expenses and money set aside by month" data={chart} xFormat="month" unit={{ kind: "money", currency: cur }} series={[{ key: "income", name: "Income", color: "#338ced", type: "bar" }, { key: "expenses", name: "Expenses", color: "#e76624", type: "bar" }, { key: "aside", name: "Saved and invested", color: "#00a888", type: "bar" }]} /> : <Empty action={<Link className="btn" href="/finance?view=import">Import a CSV file</Link>}>No entries yet. Add one by hand or import a file from your bank.</Empty>}
          </Panel>
          <Panel title="Monthly targets" action={
            <FormDialog button="Set targets" title="Monthly targets" action={saveTargets}>
              <p className="text-sm text-soft">For income, savings and investments the target is a minimum. For expenses it is a limit. Leave 0 for no target.</p>
              <div className="grid gap-4 sm:grid-cols-2">{KINDS.map((k) => <Input key={k} label={KIND_LABELS[k]} name={k} type="number" min={0} defaultValue={goal.get(k) ?? 0} />)}</div>
            </FormDialog>}>
            {targets.length ? (
              <ul className="space-y-4 text-sm">
                {KINDS.filter((k) => goal.has(k)).map((k) => {
                  const limit = k.endsWith("expense");
                  const ratio = t[k] / goal.get(k)!;
                  const over = limit && ratio > 1;
                  return <li key={k}><div className="mb-1.5 flex justify-between gap-3"><span>{KIND_LABELS[k]}</span><span className={over ? "text-bad" : !limit && ratio >= 1 ? "text-good" : ""}>{money(t[k], cur)} / {money(goal.get(k)!, cur)}{over ? ", over the limit" : !limit && ratio >= 1 ? ", reached" : ""}</span></div><Meter value={ratio} color={limit ? (over ? "var(--color-bad)" : "var(--color-edge)") : undefined} label={KIND_LABELS[k]} /></li>;
                })}
              </ul>
            ) : <p className="text-sm text-soft">Set a target for income, savings or spending to follow it here.</p>}
          </Panel>
        </div>
        <div className="mt-5 grid gap-5 xl:grid-cols-[1.4fr_1fr]">
          <Panel title="Entries this month">{rows.length ? <TransactionTable rows={rows} currency={cur} links={links} /> : <p className="text-sm text-soft">No entries in this month.</p>}</Panel>
          <Panel title="Expenses by category">
            {categories.size ? <ul className="space-y-3 text-sm">{[...categories].sort((a, b) => b[1] - a[1]).map(([name, value]) => <li key={name}><div className="mb-1 flex justify-between gap-3"><span>{name}</span><span>{money(value, cur)}</span></div><Meter value={value / expenses(t)} color="#e76624" label={name} /></li>)}</ul> : <p className="text-sm text-soft">No expenses in this month.</p>}
          </Panel>
        </div>
      </>
    );
  }

  function Entries() {
    const { q = "", kind = "", from = "", to = "" } = params;
    const rows = all.filter((t) => (!q || `${t.description} ${t.category}`.toLowerCase().includes(q.toLowerCase())) && (!kind || t.kind === kind) && (!from || t.date >= from) && (!to || t.date <= to));
    const page = Math.min(Math.max(1, Math.floor(Number(params.page)) || 1), Math.max(1, Math.ceil(rows.length / PAGE)));
    const link = (n: number) => `/finance?${new URLSearchParams({ view: "entries", q, kind, from, to, page: String(n) })}`;
    return (
      <>
        <form className="mb-5 flex flex-wrap items-end gap-3">
          <input type="hidden" name="view" value="entries" />
          <label className="min-w-44 flex-1 text-sm font-medium">Search<input className="field mt-1.5" type="search" name="q" defaultValue={q} /></label>
          <label className="text-sm font-medium">Type<select className="field mt-1.5" name="kind" defaultValue={kind}><option value="">All</option>{KINDS.map((k) => <option key={k} value={k}>{KIND_LABELS[k]}</option>)}</select></label>
          <label className="text-sm font-medium">From<input className="field mt-1.5" type="date" name="from" defaultValue={from} /></label>
          <label className="text-sm font-medium">To<input className="field mt-1.5" type="date" name="to" defaultValue={to} /></label>
          <button className="btn">Filter</button>
        </form>
        <Panel title={`${rows.length} ${rows.length === 1 ? "entry" : "entries"}`} note={rows.length ? `Total ${money(rows.reduce((s, r) => s + r.amount, 0), cur, 2)}${kind ? "" : ", all types added together"}` : undefined}>
          {rows.length ? <TransactionTable rows={rows.slice((page - 1) * PAGE, page * PAGE)} currency={cur} links={links} /> : <Empty>{all.length ? "No entry matches these filters." : "No entries yet."}</Empty>}
          {rows.length > PAGE && <nav aria-label="Pages" className="mt-4 flex items-center justify-between text-sm">{page > 1 ? <Link className="btn" href={link(page - 1)}>Newer</Link> : <span />}<span className="text-soft">Page {page} of {Math.ceil(rows.length / PAGE)}</span>{page * PAGE < rows.length ? <Link className="btn" href={link(page + 1)}>Older</Link> : <span />}</nav>}
        </Panel>
      </>
    );
  }

  async function Balance() {
    const [bal, history, goals] = await Promise.all([getBalance(user.id), db.select().from(netWorthHistory).where(eq(netWorthHistory.userId, user.id)).orderBy(asc(netWorthHistory.date)), getGoals(user.id)]);
    const section = (type: "asset" | "liability", title: string) => {
      const items = bal.items.filter((i) => i.type === type);
      return (
        <Panel title={title} action={<BalanceDialog type={type} />}>
          {items.length ? (
            <TableScroll><table className="table min-w-[30rem]"><thead><tr><th>Name</th><th className="num">Value</th><th>Source</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
              {items.map((i) => <tr key={i.id}><td>{i.name}<span className="block text-xs text-soft">{i.category}</span></td><td className="num font-medium">{money(i.value, cur)}</td><td className="text-soft">{i.source}, {date(i.asOf)}</td><td className="num"><BalanceDialog type={type} item={i} /><DeleteButton action={deleteBalanceItem} values={{ id: i.id }} what={`"${i.name}"`} /></td></tr>)}
            </tbody></table></TableScroll>
          ) : <p className="text-sm text-soft">{type === "asset" ? "Add cash, savings, investments, property and money owed to you." : "Add loans, credit and tax you owe."}</p>}
        </Panel>
      );
    };
    return (
      <>
        <Figures className="mb-5">
          <Figure label="Net worth" value={money(bal.netWorth, cur)} source="Assets minus debts" />
          <Figure label="Assets" value={money(bal.assets, cur)} source="Entered by you" />
          <Figure label="Debts" value={money(bal.liabilities, cur)} source="Entered by you" />
          <Figure label="Productive assets" value={money(bal.productive, cur)} source="Savings, funds, rentals, business" />
        </Figures>
        <div className="grid gap-5 xl:grid-cols-2">{section("asset", "Assets")}{section("liability", "Debts")}</div>
        <div className="mt-5 grid gap-5 xl:grid-cols-2">
          <Panel title="Net worth over time" note="A point is recorded on each day that you change an asset or a debt.">
            {history.length ? <Chart label="Net worth over time" xFormat="date" unit={{ kind: "money", currency: cur }} data={history.map((h) => ({ x: h.date, net: h.assets - h.liabilities }))} series={[{ key: "net", name: "Net worth", color: "#338ced", type: "area" }]} /> : <p className="text-sm text-soft">Add your first asset to start the history.</p>}
          </Panel>
          <Panel title="Financial goals" action={<GoalDialog />}>{goals.length ? <GoalList goals={goals} currency={cur} editable /> : <p className="text-sm text-soft">Add a goal, such as six months of expenses in reserve.</p>}</Panel>
        </div>
      </>
    );
  }
}
