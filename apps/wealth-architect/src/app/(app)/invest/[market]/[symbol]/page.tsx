import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { Chart } from "@/components/chart";
import { PriceImport } from "@/components/csv-import";
import { ActionForm, Area, DeleteButton, FormDialog, Hidden, Input, Submit } from "@/components/form";
import { Empty, External, Figure, Figures, PageHeader, Panel, TableScroll, Tabs } from "@/components/ui";
import { CRYPTO_ASSETS } from "@/content/companies";
import { getDb } from "@/db";
import { dividends, financials } from "@/db/schema";
import { addDays, today } from "@/lib/dates";
import { compact, date, number, percent, price, signedPercent } from "@/lib/format";
import { annualVolatility, maxDrawdown, ratios, sma } from "@/lib/investing";
import { addDividend, addPrice, deleteAsset, deleteDividend, deleteFinancials, fetchCryptoPrices, importPrices, saveFinancials, saveThesis } from "@/server/actions/investing";
import { requireUser } from "@/server/auth";
import { getMarket } from "@/server/data";

type Props = { params: Promise<{ market: string; symbol: string }>; searchParams: Promise<{ range?: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: decodeURIComponent((await params).symbol) };
}
const RANGES = [["3m", "3 months", 91], ["1y", "1 year", 365], ["5y", "5 years", 1826], ["all", "All", 100000]] as const;

export default async function AssetPage({ params, searchParams }: Props) {
  const user = await requireUser();
  const { market, symbol: raw } = await params;
  const { range: rangeId } = await searchParams;
  if (market !== "bvc" && market !== "crypto") notFound();
  const data = await getMarket(user.id, market);
  const asset = data.assets.find((a) => a.symbol === decodeURIComponent(raw));
  if (!asset) notFound();
  const db = await getDb();
  const [years, divs] = await Promise.all([
    db.select().from(financials).where(eq(financials.assetId, asset.id)).orderBy(desc(financials.year)),
    db.select().from(dividends).where(eq(dividends.assetId, asset.id)).orderBy(desc(dividends.exDate)),
  ]);
  const bvc = market === "bvc";
  const cur = bvc ? "MAD" : "USD";
  const now = today();
  const prices = data.prices.get(asset.id) ?? [];
  const last = prices.at(-1);
  const range = RANGES.find((r) => r[0] === rangeId) ?? RANGES[1];
  const averages = { short: sma(prices.map((p) => p.close), 20), long: sma(prices.map((p) => p.close), 50) };
  const shown = last ? prices.map((p, i) => ({ x: p.date, close: p.close, short: averages.short[i] ?? null, long: averages.long[i] ?? null })).filter((p) => p.x >= addDays(last.date, -range[2])) : [];
  const closes = shown.map((p) => p.close);
  // Daily volatility only makes sense when the prices really are daily.
  const span = shown.length > 1 ? (Date.parse(shown.at(-1)!.x) - Date.parse(shown[0]!.x)) / 86_400_000 / (shown.length - 1) : Infinity;
  const volatility = span <= 2 ? annualVolatility(closes, bvc ? 250 : 365) : null;
  const sources = [...new Set(prices.filter((p) => p.date >= (shown[0]?.x ?? "")).map((p) => p.source))];
  const perShare = last ? divs.filter((d) => d.exDate > addDays(last.date, -365) && d.exDate <= last.date).reduce((s, d) => s + d.perShare, 0) : 0;
  const latest = years[0];
  const r = latest ? ratios(latest, last?.close ?? null, perShare || null) : null;
  const canFetch = !bvc && CRYPTO_ASSETS.some((c) => c.symbol === asset.symbol);
  const base = `/invest/${market}/${encodeURIComponent(asset.symbol)}`;

  const yearForm = (y?: (typeof years)[number]) => (
    <FormDialog wide button={y ? "Edit" : "Add a year"} className={y ? "btn btn-quiet" : "btn"} title={y ? `Figures for ${y.year}` : "Add a financial year"} action={saveFinancials}>
      <Hidden values={{ assetId: asset.id }} />
      <p className="text-sm text-soft">Enter full amounts in MAD, not in millions or thousands. Use consolidated figures (group share). Leave unknown fields empty.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Year" name="year" type="number" step={1} min={1990} max={2100} required readOnly={Boolean(y)} defaultValue={y?.year ?? Number(now.slice(0, 4)) - 1} />
        <Input label="Revenue" name="revenue" type="number" defaultValue={y?.revenue ?? ""} hint="For a bank: net banking income." /><Input label="Net income" name="netIncome" type="number" defaultValue={y?.netIncome ?? ""} /><Input label="Equity" name="equity" type="number" defaultValue={y?.equity ?? ""} /><Input label="Financial debt" name="debt" type="number" min={0} defaultValue={y?.debt ?? ""} /><Input label="Number of shares" name="shares" type="number" min={0} defaultValue={y?.shares ?? ""} />
      </div>
      <Input label="Source" name="source" required maxLength={300} defaultValue={y?.source} placeholder="Annual report 2025, page 84, or a link" />
    </FormDialog>
  );
  const show = (v: number | null | undefined, f: (n: number) => string) => (v == null ? "No data" : f(v));

  return (
    <>
      <p className="mb-3 text-sm text-soft"><Link className="link" href={`/invest/${market}`}>{bvc ? "Bourse de Casablanca" : "Cryptocurrency"}</Link></p>
      <PageHeader title={`${asset.symbol}, ${asset.name}`} intro={asset.sector || undefined}>
        <DeleteButton action={deleteAsset} values={{ id: asset.id, market }} what={asset.symbol} consequence="Its prices, figures, dividends and investment case are deleted too. This cannot be undone." label="Remove from watchlist" className="btn" />
      </PageHeader>
      <Figures className="mb-5">
        <Figure label="Last close" value={last ? `${price(last.close)} ${cur}` : "No price"} source={last ? `${date(last.date)}, ${last.source}` : "Add or import prices"} />
        <Figure label={`Change, ${range[1].toLowerCase()}`} value={closes.length > 1 ? signedPercent(closes.at(-1)! / closes[0]! - 1) : "Not enough data"} source={shown[0] ? `Since ${date(shown[0].x)}` : undefined} />
        <Figure label="Volatility per year" value={volatility === null ? "Not enough data" : percent(volatility)} source="Needs 20 or more daily prices" />
        <Figure label="Largest fall" value={closes.length > 1 ? percent(maxDrawdown(closes), 1) : "Not enough data"} source="From a peak, in the chosen period" />
      </Figures>
      <Panel title="Price history" className="mb-5" action={
        <>
          {canFetch && <ActionForm action={fetchCryptoPrices} className="flex flex-col gap-1"><Hidden values={{ assetId: asset.id }} /><Submit className="btn btn-main">Download 1 year from CoinGecko</Submit></ActionForm>}
          <PriceImport action={importPrices} assetId={asset.id} />
          <FormDialog button="Add price" title="Add a closing price" action={addPrice}><Hidden values={{ assetId: asset.id }} /><div className="grid gap-4 sm:grid-cols-2"><Input label="Date" name="date" type="date" required max={now} defaultValue={now} /><Input label={`Closing price (${cur})`} name="close" type="number" min={0} required /></div><Input label="Source" name="source" required maxLength={300} placeholder={bvc ? "casablanca-bourse.com" : "coingecko.com"} /></FormDialog>
        </>}>
        {shown.length ? (
          <>
            <Tabs label="Period" current={range[0]} items={RANGES.map(([id, label]) => ({ id, label, href: `${base}?range=${id}` }))} />
            <Chart label={`Closing prices of ${asset.symbol}`} height={300} xFormat="date" zeroBased={false} unit={{ kind: "price", currency: cur }} data={shown} series={[{ key: "close", name: "Close", color: "#338ced" }, ...(shown.length >= 20 ? [{ key: "short", name: "20-day average", color: "#e76624" }] : []), ...(shown.some((p) => p.long !== null) && shown.length >= 20 ? [{ key: "long", name: "50-day average", color: "#00a888", dashed: true }] : [])]} />
            <p className="mt-3 text-xs text-soft [overflow-wrap:anywhere]">Sources: {sources.slice(0, 4).join("; ")}{sources.length > 4 && ` and ${sources.length - 4} more`}. Averages count recorded prices, so gaps in the data distort them.</p>
          </>
        ) : <Empty>{bvc ? "Download historical prices as a CSV file from an official source and import them here." : canFetch ? "Download a year of daily prices, or import a CSV file." : "Import a CSV file or add prices by hand."}</Empty>}
      </Panel>
      {bvc && (
        <>
          <Panel title="Financial ratios" className="mb-5" note={latest ? `Year ${latest.year}, with the last recorded price. Dividends cover the 12 months before that price.` : undefined}>
            {r ? <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm sm:grid-cols-3 lg:grid-cols-5">{([["Market capitalisation", show(r.marketCap, (n) => `${compact(n)} MAD`)], ["EPS", show(r.eps, (n) => `${number(n, 2)} MAD`)], ["P/E", latest!.netIncome !== null && latest!.netIncome <= 0 ? "Loss, no P/E" : show(r.pe, (n) => number(n, 1))], ["P/B", show(r.pb, (n) => number(n, 2))], ["Return on equity", show(r.roe, (n) => percent(n, 1))], ["Net margin", show(r.netMargin, (n) => percent(n, 1))], ["Debt / equity", show(r.debtToEquity, (n) => number(n, 2))], ["Dividend yield, gross", show(r.yield, (n) => percent(n, 1))], ["Payout", show(r.payout, (n) => percent(n))]] as const).map(([k, v]) => <div key={k}><dt className="text-soft">{k}</dt><dd className="mt-0.5 text-base font-semibold">{v}</dd></div>)}</dl> : <p className="text-sm text-soft">Add a financial year below to calculate the ratios.</p>}
          </Panel>
          <div className="mb-5 grid gap-5 xl:grid-cols-[1.5fr_1fr]">
            <Panel title="Financial figures" action={yearForm()}>
              {years.length ? <TableScroll><table className="table min-w-[40rem]"><thead><tr><th>Year</th><th className="num">Revenue</th><th className="num">Net income</th><th className="num">Equity</th><th className="num">Debt</th><th className="num">Shares</th><th>Source</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{years.map((y) => <tr key={y.id}><td>{y.year}</td>{[y.revenue, y.netIncome, y.equity, y.debt, y.shares].map((v, i) => <td key={i} className="num">{v == null ? <span className="text-soft">–</span> : compact(v)}</td>)}<td className="max-w-44 text-xs text-soft [overflow-wrap:anywhere]"><External href={y.source}>{y.source}</External></td><td className="num">{yearForm(y)}<DeleteButton action={deleteFinancials} values={{ id: y.id }} what={`the figures for ${y.year}`} /></td></tr>)}</tbody></table></TableScroll> : <Empty>Take the figures from the company&apos;s annual report and note the page. This app does not supply figures, so nothing here is invented.</Empty>}
            </Panel>
            <Panel title="Dividend history" action={<FormDialog button="Add dividend" title="Add a dividend" action={addDividend}><Hidden values={{ assetId: asset.id }} /><div className="grid gap-4 sm:grid-cols-2"><Input label="Ex-dividend date" name="exDate" type="date" required /><Input label="Gross amount per share (MAD)" name="perShare" type="number" min={0} required /></div><Input label="Source" name="source" required maxLength={300} /></FormDialog>}>
              {divs.length ? <TableScroll><table className="table"><thead><tr><th>Ex-date</th><th className="num">Per share</th><th>Source</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{divs.map((d) => <tr key={d.id}><td className="whitespace-nowrap">{date(d.exDate)}</td><td className="num">{price(d.perShare)}</td><td className="text-xs text-soft [overflow-wrap:anywhere]"><External href={d.source}>{d.source}</External></td><td className="num"><DeleteButton action={deleteDividend} values={{ id: d.id }} what={`the dividend of ${date(d.exDate)}`} /></td></tr>)}</tbody></table></TableScroll> : <p className="text-sm text-soft">No dividends recorded.</p>}
            </Panel>
          </div>
        </>
      )}
      <Panel title={bvc ? "Investment case" : "Research notes"}>
        <ActionForm action={saveThesis}>
          <Hidden values={{ id: asset.id }} />
          <div className="grid gap-4 sm:grid-cols-2"><Input label="Name" name="name" required defaultValue={asset.name} />{bvc && <Input label="Sector" name="sector" defaultValue={asset.sector} />}</div>
          <Area label={bvc ? "The case, the best argument against it, and what would change your mind" : "What you learned, with sources"} name="thesis" rows={9} defaultValue={asset.thesis} />
          <Submit>Save</Submit>
        </ActionForm>
      </Panel>
    </>
  );
}
