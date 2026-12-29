import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, inArray } from "drizzle-orm";
import { Chart } from "@/components/chart";
import { ActionForm, Area, DeleteButton, FormDialog, Hidden, Input, Select, Submit } from "@/components/form";
import { AddCompany, TradeDialog } from "@/components/invest-dialogs";
import { PrintButton } from "@/components/print-button";
import { PositionCalculator, StrategyTester } from "@/components/risk-tools";
import { Empty, External, Figure, Figures, Meter, Notice, PageHeader, Panel, TableScroll, Tabs, Tag } from "@/components/ui";
import { CRYPTO_ASSETS } from "@/content/companies";
import { AUTHORITIES, CRYPTO_NOTES, REVIEWED } from "@/content/regulation";
import { getDb } from "@/db";
import { dividends, financials, journal, regulationChecks } from "@/db/schema";
import { addDays, daysBetween, today } from "@/lib/dates";
import { compact, date, money, number, percent, price, signedPercent } from "@/lib/format";
import { expectancy, lastOnOrBefore, maxDrawdown, ratios, valueHistory } from "@/lib/investing";
import { addAsset, addRegulationCheck, createPortfolio, deleteJournal, deletePortfolio, deleteRegulationCheck, deleteTrade, saveJournal } from "@/server/actions/investing";
import { requireUser } from "@/server/auth";
import { getMarket } from "@/server/data";

type Props = { params: Promise<{ market: string }>; searchParams: Promise<Record<string, string | undefined>> };
type JournalRow = typeof journal.$inferSelect;
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await params).market === "crypto" ? "Cryptocurrency" : "Bourse de Casablanca" };
}

export default async function MarketPage({ params, searchParams }: Props) {
  const user = await requireUser();
  const { market } = await params;
  if (market !== "bvc" && market !== "crypto") notFound();
  const query = await searchParams;
  const bvc = market === "bvc";
  const views = [["watchlist", "Watchlist"], ["portfolio", "Simulated portfolios"], ...(bvc ? [["compare", "Compare companies"], ["dividends", "Dividends"]] : []), ["journal", "Journal"], ["tools", "Risk and testing"], ["rules", "Rules and sources"]] as [string, string][];
  const view = views.some(([id]) => id === query.view) ? query.view! : "watchlist";
  const data = await getMarket(user.id, market);
  const db = await getDb();
  const cur = bvc ? "MAD" : "USD";
  const now = today();
  const symbols = new Map(data.assets.map((a) => [a.id, a.symbol]));
  const latest = (id: string) => data.prices.get(id)?.at(-1) ?? null;

  return (
    <>
      <PageHeader title={bvc ? "Bourse de Casablanca" : "Cryptocurrency"} intro={bvc ? "Study listed Moroccan companies and practise with simulated money." : "Study BTC and ETH and practise spot trading with simulated money."}>
        <Link className="btn" href={`/learn/${market}`}>Lessons</Link>
      </PageHeader>
      {!bvc && <div className="mb-5"><Notice title="High risk">You can lose everything you put into crypto. This section offers simulation only, without leverage. Read <Link className="link text-ink" href="/invest/crypto?view=rules">Rules and sources</Link> before you consider anything real in Morocco.</Notice></div>}
      <Tabs label="Sections" current={view} items={views.map(([id, label]) => ({ id, label, href: `/invest/${market}${id === "watchlist" ? "" : `?view=${id}`}` }))} />
      {view === "watchlist" && <Watchlist />}
      {view === "portfolio" && <Portfolio />}
      {view === "compare" && <Compare />}
      {view === "dividends" && <Dividends />}
      {view === "journal" && <Journal />}
      {view === "tools" && <Tools />}
      {view === "rules" && <Rules />}
    </>
  );

  function Watchlist() {
    const q = (query.q ?? "").toLowerCase();
    const rows = data.assets.filter((a) => !q || `${a.symbol} ${a.name} ${a.sector}`.toLowerCase().includes(q));
    const missing = CRYPTO_ASSETS.filter((c) => !data.assets.some((a) => a.symbol === c.symbol));
    return (
      <Panel title="Watchlist" note="Closing prices that you entered, imported or downloaded. This is not a live feed." action={bvc ? <AddCompany existing={data.assets.map((a) => a.symbol)} /> : (
        <>
          {missing.map((c) => <ActionForm key={c.symbol} action={addAsset} quiet><Hidden values={{ market, symbol: c.symbol, name: c.name }} /><Submit className="btn btn-main">Add {c.symbol}</Submit></ActionForm>)}
          <FormDialog button="Add another asset" title="Add a crypto asset" action={addAsset} submit="Add asset"><Hidden values={{ market }} /><Input label="Symbol" name="symbol" required maxLength={12} /><Input label="Name" name="name" required /><p className="text-xs text-soft">Small coins are easily manipulated. For practice, BTC and ETH are enough.</p></FormDialog>
        </>
      )}>
        {data.assets.length === 0 ? <Empty>{bvc ? "Add the first company you want to study." : "Add BTC and ETH to begin."}</Empty> : (
          <>
            {data.assets.length > 8 && <form className="mb-4 flex max-w-md gap-2"><label className="sr-only" htmlFor="q">Filter by ticker, name or sector</label><input id="q" name="q" type="search" className="field" placeholder="Ticker, name or sector" defaultValue={query.q} /><button className="btn">Filter</button></form>}
            <TableScroll>
              <table className="table min-w-[42rem]">
                <thead><tr><th>Asset</th>{bvc && <th>Sector</th>}<th className="num">Last close</th><th className="num">30 days</th><th className="num">1 year</th><th>Date and source</th></tr></thead>
                <tbody>
                  {rows.map((a) => {
                    const history = data.prices.get(a.id) ?? [];
                    const last = history.at(-1);
                    const change = (days: number) => {
                      if (!last) return null;
                      const then = lastOnOrBefore(history, addDays(last.date, -days));
                      // Compare only with a price close to the date in question.
                      return then && daysBetween(then.date, addDays(last.date, -days)) <= 7 ? last.close / then.close - 1 : null;
                    };
                    const cell = (v: number | null) => <td className={`num ${v === null ? "text-soft" : v > 0 ? "text-good" : v < 0 ? "text-bad" : ""}`}>{v === null ? "No data" : signedPercent(v)}</td>;
                    return (
                      <tr key={a.id}>
                        <td><Link className="link font-medium" href={`/invest/${market}/${encodeURIComponent(a.symbol)}`}>{a.symbol}</Link><span className="block text-xs text-soft">{a.name}</span></td>
                        {bvc && <td>{a.sector || <span className="text-soft">Not set</span>}</td>}
                        <td className="num font-medium">{last ? `${price(last.close)} ${cur}` : <Link className="link font-normal" href={`/invest/${market}/${encodeURIComponent(a.symbol)}`}>Add prices</Link>}</td>
                        {cell(change(30))}{cell(change(365))}
                        <td className="max-w-64 text-xs text-soft [overflow-wrap:anywhere]">{last ? <>{date(last.date)}{daysBetween(last.date, now) > 7 && <span className="text-warn"> ({daysBetween(last.date, now)} days old)</span>}<br />{last.source}</> : "No price recorded"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableScroll>
            {rows.length === 0 && <p className="mt-3 text-sm text-soft">No asset matches this filter.</p>}
          </>
        )}
      </Panel>
    );
  }

  function Portfolio() {
    const create = (
      <FormDialog button="New simulated portfolio" className={data.portfolios.length ? "btn" : "btn btn-main"} title="New simulated portfolio" action={createPortfolio} submit="Create portfolio">
        <Hidden values={{ market: market as string }} /><Input label="Name" name="name" required defaultValue={bvc ? "Long-term practice" : "Paper trading"} /><Input label={`Simulated starting cash (${cur})`} name="startingCash" type="number" min={1} required defaultValue={bvc ? 100000 : 10000} hint="Choose an amount you could really have, so that the practice is realistic." />
      </FormDialog>
    );
    const v = data.valued.find((x) => x.portfolio.id === query.id) ?? data.valued[0];
    if (!v) return <Empty action={create}>Create a portfolio with simulated cash, then record trades at real historical or current prices.</Empty>;
    const { portfolio, ledger, positions, trades } = v;
    const history = valueHistory(portfolio.startingCash, trades, data.prices);
    const sorted = [...positions].sort((a, b) => b.value - a.value);
    const sectors = new Map<string, number>();
    for (const p of positions) { const s = data.assets.find((a) => a.id === p.assetId)?.sector || "Sector not set"; sectors.set(s, (sectors.get(s) ?? 0) + p.value); }
    const topSector = [...sectors].sort((a, b) => b[1] - a[1])[0];
    const top = sorted[0];
    const warnings = [
      ...(bvc && top && top.value / v.value > 0.15 ? [`${symbols.get(top.assetId)} is ${percent(top.value / v.value)} of the portfolio. A common starting limit per company is 10–15%.`] : []),
      ...(bvc && topSector && topSector[1] / v.value > 0.3 ? [`${topSector[0]} is ${percent(topSector[1] / v.value)} of the portfolio. A common starting limit per sector is 30%.`] : []),
      ...(positions.some((p) => daysBetween(p.priceDate, now) > 30) ? ["Some holdings are valued with prices older than 30 days. Update them for a meaningful result."] : []),
    ];
    const names = [...sorted.map((p) => ({ name: symbols.get(p.assetId) ?? "", value: p.value })), { name: "Simulated cash", value: ledger.cash }];
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="no-print flex flex-wrap gap-2">{data.portfolios.map((p) => <Link key={p.id} className={`btn ${p.id === portfolio.id ? "border-emerald" : ""}`} aria-current={p.id === portfolio.id ? "true" : undefined} href={`/invest/${market}?view=portfolio&id=${p.id}`}>{p.name}</Link>)}{create}</div>
          <PrintButton label="Print report" />
        </div>
        <Figures>
          <Figure simulated label={`${portfolio.name}, value`} value={money(v.value, cur, 2)} source="Simulated, not real money" />
          <Figure simulated label="Result" value={signedPercent(v.result / portfolio.startingCash)} tone={v.result > 0 ? "good" : v.result < 0 ? "bad" : undefined} source={`${money(v.result, cur, 2)} since ${money(portfolio.startingCash, cur)}`} />
          <Figure simulated label="Realised result" value={money(ledger.realized, cur, 2)} source={`Fees paid ${money(ledger.fees, cur, 2)}`} />
          <Figure simulated label="Largest fall" value={history.length > 1 ? percent(maxDrawdown([portfolio.startingCash, ...history.map((h) => h.value)]), 1) : "Not enough data"} source="From a peak, on days with a price" />
        </Figures>
        {warnings.length > 0 && <Notice title="Risk check"><ul className="list-disc space-y-1 pl-4">{warnings.map((w) => <li key={w}>{w}</li>)}</ul></Notice>}
        <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
          <Panel simulated title="Holdings" action={data.assets.length ? <TradeDialog portfolioId={portfolio.id} today={now} currency={cur} assets={data.assets.map((a) => ({ id: a.id, symbol: a.symbol, close: latest(a.id)?.close ?? null, date: latest(a.id)?.date ?? null }))} /> : <Link className="btn btn-main" href={`/invest/${market}`}>Add an asset first</Link>}>
            {positions.length ? (
              <TableScroll><table className="table min-w-[36rem]"><thead><tr><th>Asset</th><th className="num">Quantity</th><th className="num">Average cost</th><th className="num">Price</th><th className="num">Value</th><th className="num">Result</th></tr></thead><tbody>
                {sorted.map((p) => <tr key={p.assetId}><td><Link className="link font-medium" href={`/invest/${market}/${encodeURIComponent(symbols.get(p.assetId)!)}`}>{symbols.get(p.assetId)}</Link></td><td className="num">{number(p.quantity, 8)}</td><td className="num">{price(p.cost / p.quantity)}</td><td className="num">{price(p.price)}<span className="block text-xs text-soft">{p.fromTrade ? "your trade, " : ""}{date(p.priceDate)}</span></td><td className="num">{money(p.value, cur, 2)}</td><td className={`num ${p.value > p.cost ? "text-good" : p.value < p.cost ? "text-bad" : ""}`}>{signedPercent(p.value / p.cost - 1)}</td></tr>)}
              </tbody></table></TableScroll>
            ) : <p className="text-sm text-soft">Only cash so far. Write the reason in your journal, then record the first trade.</p>}
          </Panel>
          <Panel simulated title="Allocation">
            <ul className="space-y-3 text-sm">{names.map((n) => <li key={n.name}><div className="mb-1 flex justify-between"><span>{n.name}</span><span>{percent(v.value ? n.value / v.value : 0, 1)}</span></div><Meter value={v.value ? n.value / v.value : 0} color={n.name === "Simulated cash" ? "var(--color-edge)" : "#338ced"} label={n.name} /></li>)}</ul>
            {bvc && sectors.size > 0 && <div className="mt-5 border-t border-line pt-4 text-sm"><h3 className="mb-2 font-medium">By sector</h3>{[...sectors].sort((a, b) => b[1] - a[1]).map(([name, value]) => <p key={name} className="flex justify-between py-0.5"><span>{name}</span><span>{percent(value / v.value, 1)}</span></p>)}</div>}
          </Panel>
        </div>
        {history.length > 1 && <Panel simulated title="Value over time" note="Calculated on days with a trade or a recorded price."><Chart label="Simulated portfolio value over time" xFormat="date" zeroBased={false} unit={{ kind: "money", currency: cur }} data={history.map((h) => ({ x: h.date, value: h.value }))} series={[{ key: "value", name: "Simulated value", color: "#338ced" }]} /></Panel>}
        <Panel simulated title="Trades" action={<DeleteButton action={deletePortfolio} values={{ id: portfolio.id }} what={`"${portfolio.name}"`} consequence="All its simulated trades are deleted too. This cannot be undone." label="Delete portfolio" />}>
          {trades.length ? (
            <TableScroll><table className="table min-w-[36rem]"><thead><tr><th>Date</th><th>Trade</th><th className="num">Quantity</th><th className="num">Price</th><th className="num">Fee</th><th className="num">Total</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
              {[...trades].reverse().map((t) => <tr key={t.id}><td>{date(t.date)}</td><td><span className="capitalize">{t.side}</span> {symbols.get(t.assetId)}</td><td className="num">{number(t.quantity, 8)}</td><td className="num">{price(t.price)}</td><td className="num">{number(t.fee, 2)}</td><td className="num">{money(t.quantity * t.price + (t.side === "buy" ? t.fee : -t.fee), cur, 2)}</td><td className="num"><DeleteButton action={deleteTrade} values={{ id: t.id, portfolioId: portfolio.id }} what={`the ${t.side} of ${symbols.get(t.assetId)}`} /></td></tr>)}
            </tbody></table></TableScroll>
          ) : <p className="text-sm text-soft">No simulated trades yet.</p>}
          <p className="mt-4 text-xs text-soft">Dividends, taxes and price gaps are not included. Real results would differ.</p>
        </Panel>
      </div>
    );
  }

  async function Compare() {
    const ids = data.assets.map((a) => a.id);
    const [years, divs] = ids.length ? await Promise.all([db.select().from(financials).where(inArray(financials.assetId, ids)).orderBy(desc(financials.year)), db.select().from(dividends).where(inArray(dividends.assetId, ids))]) : [[], []];
    const sectors = [...new Set(data.assets.map((a) => a.sector).filter(Boolean))].sort();
    const rows = data.assets.filter((a) => !query.sector || a.sector === query.sector).flatMap((a) => {
      const fin = years.find((y) => y.assetId === a.id);
      if (!fin) return [];
      const last = latest(a.id);
      const cutoff = last ? addDays(last.date, -365) : null;
      const perShare = divs.filter((d) => d.assetId === a.id && cutoff && last && d.exDate > cutoff && d.exDate <= last.date).reduce((s, d) => s + d.perShare, 0);
      const before = years.find((y) => y.assetId === a.id && y.year === fin.year - 1);
      return [{ a, fin, last, r: ratios(fin, last?.close ?? null, perShare || null), growth: before?.revenue && fin.revenue != null ? fin.revenue / before.revenue - 1 : null }];
    });
    const show = (v: number | null, f: (n: number) => string) => (v === null ? <span className="text-soft">No data</span> : f(v));
    const missing = data.assets.filter((a) => !years.some((y) => y.assetId === a.id));
    return (
      <Panel title="Compare companies" note="Latest financial year you entered for each company, with your latest recorded price. Compare companies of the same sector and year." action={sectors.length > 1 ? <form className="flex gap-2"><input type="hidden" name="view" value="compare" /><label className="sr-only" htmlFor="sector">Sector</label><select id="sector" name="sector" className="field" defaultValue={query.sector ?? ""}><option value="">All sectors</option>{sectors.map((s) => <option key={s}>{s}</option>)}</select><button className="btn">Filter</button></form> : undefined}>
        {rows.length ? (
          <TableScroll><table className="table min-w-[56rem]"><thead><tr><th>Company</th><th className="num">Year</th><th className="num">Market cap</th><th className="num">P/E</th><th className="num">P/B</th><th className="num">ROE</th><th className="num">Net margin</th><th className="num">Debt / equity</th><th className="num">Revenue growth</th><th className="num">Dividend yield</th></tr></thead><tbody>
            {rows.map(({ a, fin, r, growth, last }) => <tr key={a.id}><td><Link className="link font-medium" href={`/invest/bvc/${encodeURIComponent(a.symbol)}`}>{a.symbol}</Link><span className="block text-xs text-soft">{a.sector}{last && `, price of ${date(last.date)}`}</span></td><td className="num">{fin.year}</td><td className="num">{show(r.marketCap, compact)}</td><td className="num">{show(r.pe, (n) => number(n, 1))}</td><td className="num">{show(r.pb, (n) => number(n, 2))}</td><td className="num">{show(r.roe, (n) => percent(n, 1))}</td><td className="num">{show(r.netMargin, (n) => percent(n, 1))}</td><td className="num">{show(r.debtToEquity, (n) => number(n, 2))}</td><td className="num">{show(growth, (n) => signedPercent(n))}</td><td className="num">{show(r.yield, (n) => percent(n, 1))}</td></tr>)}
          </tbody></table></TableScroll>
        ) : <Empty action={<Link className="btn" href="/invest/bvc">Open the watchlist</Link>}>{query.sector ? "No company in this sector has figures yet." : "Open a company and enter one year of figures from its annual report to compare it here."}</Empty>}
        {missing.length > 0 && rows.length > 0 && <p className="mt-4 text-sm text-soft">Without figures: {missing.map((a) => a.symbol).join(", ")}</p>}
      </Panel>
    );
  }

  async function Dividends() {
    const ids = data.assets.map((a) => a.id);
    const rows = ids.length ? await db.select().from(dividends).where(inArray(dividends.assetId, ids)).orderBy(desc(dividends.exDate)) : [];
    return (
      <Panel title="Dividends" note="Gross amounts per share, before tax, that you recorded in the company profiles.">
        {rows.length ? <TableScroll><table className="table"><thead><tr><th>Ex-dividend date</th><th>Company</th><th className="num">Per share</th><th>Source</th></tr></thead><tbody>{rows.map((d) => <tr key={d.id}><td>{date(d.exDate)}{d.exDate > now && <> <Tag>Upcoming</Tag></>}</td><td><Link className="link" href={`/invest/bvc/${encodeURIComponent(symbols.get(d.assetId)!)}`}>{symbols.get(d.assetId)}</Link></td><td className="num">{price(d.perShare)} MAD</td><td className="text-soft [overflow-wrap:anywhere]"><External href={d.source}>{d.source}</External></td></tr>)}</tbody></table></TableScroll> : <Empty action={<Link className="btn" href="/invest/bvc">Open the watchlist</Link>}>Open a company and add its dividends to see the calendar here.</Empty>}
      </Panel>
    );
  }

  async function Journal() {
    const all = await db.select().from(journal).where(and(eq(journal.userId, user.id), eq(journal.market, market as "bvc" | "crypto"))).orderBy(desc(journal.date));
    const q = (query.q ?? "").toLowerCase();
    const rows = all.filter((j) => !q || `${j.title} ${j.symbol} ${j.reasoning} ${j.mistake} ${j.lesson}`.toLowerCase().includes(q));
    const e = expectancy(all.flatMap((j) => (j.resultR === null ? [] : [j.resultR])));
    const mistakes = new Map<string, number>();
    for (const j of all) if (j.mistake) mistakes.set(j.mistake.toLowerCase(), (mistakes.get(j.mistake.toLowerCase()) ?? 0) + 1);
    const form = (j?: JournalRow) => (
      <FormDialog wide button={j ? "Edit" : "New entry"} className={j ? "btn btn-quiet" : "btn btn-main"} title={j ? "Edit journal entry" : "New journal entry"} action={saveJournal} submit="Save entry">
        <Hidden values={{ market: market as string, ...(j && { id: j.id }) }} />
        <div className="grid gap-4 sm:grid-cols-3"><Input label="Title" name="title" required defaultValue={j?.title} className="sm:col-span-3" /><Input label="Date" name="date" type="date" required defaultValue={j?.date ?? now} /><Input label="Symbol" name="symbol" maxLength={12} defaultValue={j?.symbol} /><Input label="Emotion" name="emotion" maxLength={100} defaultValue={j?.emotion} placeholder="Calm, 3 of 10" /></div>
        <Area label="Reasoning and plan" name="reasoning" required rows={4} defaultValue={j?.reasoning} hint="Why, at what price, with which stop or exit reason, and how much." />
        <div className="grid gap-4 sm:grid-cols-2"><Input label="Result in R" name="resultR" type="number" defaultValue={j?.resultR ?? ""} hint="Gain or loss divided by the amount risked. Leave empty while open." /><Input label="Mistake" name="mistake" maxLength={200} defaultValue={j?.mistake} hint="Use the same words each time, so that they can be counted." /></div>
        <Area label="Lesson" name="lesson" defaultValue={j?.lesson} />
      </FormDialog>
    );
    return (
      <>
        {e && <Figures className="mb-5"><Figure label="Closed decisions" value={e.count} source="Entries with a result" /><Figure label="Successful" value={percent(e.winRate)} source="Result above zero" /><Figure label="Average result" value={`${e.average > 0 ? "+" : ""}${number(e.average, 2)} R`} tone={e.average > 0 ? "good" : e.average < 0 ? "bad" : undefined} source={e.count < 30 ? "Fewer than 30 results: may be luck" : "Per decision"} /><Figure label="Most frequent mistake" value={[...mistakes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "None noted"} source={mistakes.size ? `${Math.max(...mistakes.values())} times` : "Note mistakes to count them"} /></Figures>}
        <Panel title="Journal" action={form()}>
          {all.length > 5 && <form className="mb-4 flex max-w-md gap-2"><input type="hidden" name="view" value="journal" /><label className="sr-only" htmlFor="jq">Search the journal</label><input id="jq" name="q" type="search" className="field" defaultValue={query.q} /><button className="btn">Search</button></form>}
          {rows.length ? (
            <ul className="divide-y divide-line">
              {rows.map((j) => (
                <li key={j.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-medium">{j.title}</h3><p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-soft">{date(j.date)}{j.symbol && <Tag>{j.symbol}</Tag>}{j.emotion && <span>{j.emotion}</span>}{j.resultR !== null && <span className={j.resultR > 0 ? "text-good" : j.resultR < 0 ? "text-bad" : ""}>{j.resultR > 0 ? "+" : ""}{j.resultR} R</span>}</p></div><div>{form(j)}<DeleteButton action={deleteJournal} values={{ id: j.id }} what={`"${j.title}"`} /></div></div>
                  <p className="mt-2 max-w-[75ch] text-sm whitespace-pre-line">{j.reasoning}</p>
                  {j.mistake && <p className="mt-2 text-sm"><span className="text-soft">Mistake:</span> {j.mistake}</p>}
                  {j.lesson && <p className="mt-1 max-w-[75ch] text-sm whitespace-pre-line"><span className="text-soft">Lesson:</span> {j.lesson}</p>}
                </li>
              ))}
            </ul>
          ) : <Empty>{all.length ? "No entry matches this search." : "Write the first entry before a simulated trade, not after it."}</Empty>}
        </Panel>
      </>
    );
  }

  function Tools() {
    const testable = data.assets.filter((a) => (data.prices.get(a.id)?.length ?? 0) > 10).map((a) => { const p = data.prices.get(a.id)!; return { id: a.id, label: a.symbol, currency: cur, prices: p.map(({ date, close }) => ({ date, close })), sources: [...new Set(p.map((x) => x.source))].slice(0, 3).join("; ") }; });
    return (
      <div className="space-y-5">
        <Panel title="Position size" note="How much to buy so that a normal loss stays small. Spot purchases only, without leverage."><PositionCalculator currency={cur} /></Panel>
        <Panel title="Strategy test" simulated><StrategyTester assets={testable} /></Panel>
      </div>
    );
  }

  async function Rules() {
    const checks = await db.select().from(regulationChecks).where(eq(regulationChecks.userId, user.id)).orderBy(desc(regulationChecks.date));
    return (
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <div className="space-y-5">
          {!bvc && (
            <Panel title="Crypto in Morocco" note={`Reviewed in ${REVIEWED} from press and legal commentary. Not legal advice.`}>
              <ul className="space-y-4 text-sm">{CRYPTO_NOTES.map((n) => <li key={n.text}><Tag>{n.status}</Tag><p className="mt-1.5">{n.text}</p></li>)}</ul>
              <p className="mt-4 text-sm"><Link className="link" href="/learn/lesson/crypto-morocco">Read the full lesson</Link></p>
            </Panel>
          )}
          {bvc && <Panel title="Before you invest for real"><ul className="list-disc space-y-2 pl-5 text-sm marker:text-emerald"><li>Check in the AMMC&apos;s official list that the intermediary is authorised.</li><li>Ask for the complete fee schedule, including minimum fees.</li><li>Confirm this year&apos;s tax on gains and dividends with the DGI or your intermediary.</li><li>Keep trade confirmations and annual statements.</li></ul><p className="mt-4 text-sm"><Link className="link" href="/learn/lesson/bvc-rules">Read the lesson on rules and taxation</Link></p></Panel>}
          <Panel title="Official sources"><ul className="space-y-3 text-sm">{AUTHORITIES.map((a) => { const last = checks.find((c) => c.authority === a.id); return <li key={a.id}><External href={a.url}>{a.name}</External><p className="text-soft">{a.role}. {last ? `You last checked on ${date(last.date)}.` : "You have not checked it yet."}</p></li>; })}<li><External href="https://www.casablanca-bourse.com/">Bourse de Casablanca</External><p className="text-soft">Prices, indices, notices and listed companies.</p></li></ul></Panel>
        </div>
        <Panel title="Regulation log" note="Rules change. Note what you found, where and when." action={
          <FormDialog button="Record a check" className="btn btn-main" title="Record a check of the rules" action={addRegulationCheck}>
            <div className="grid gap-4 sm:grid-cols-2"><Select label="Authority" name="authority" options={AUTHORITIES.map((a) => ({ value: a.id, label: a.name }))} /><Input label="Date" name="date" type="date" required max={now} defaultValue={now} /></div>
            <Area label="What you found" name="finding" required rows={4} /><Input label="Link" name="url" type="url" placeholder="https://" />
          </FormDialog>}>
          {checks.length ? <ul className="divide-y divide-line/60 text-sm">{checks.map((c) => <li key={c.id} className="py-3"><div className="flex items-start justify-between gap-3"><p className="font-medium">{AUTHORITIES.find((a) => a.id === c.authority)?.name}, {date(c.date)}</p><DeleteButton action={deleteRegulationCheck} values={{ id: c.id }} what="this check" /></div><p className="whitespace-pre-line">{c.finding}</p>{c.url && <p className="mt-1 [overflow-wrap:anywhere]"><External href={c.url}>{c.url}</External></p>}</li>)}</ul> : <Empty>No checks yet. Start with the lesson exercise: find the current status of draft law 42.25.</Empty>}
        </Panel>
      </div>
    );
  }
}
