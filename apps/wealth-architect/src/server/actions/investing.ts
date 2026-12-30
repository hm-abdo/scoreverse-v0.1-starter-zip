"use server";
import { and, asc, eq, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { CRYPTO_ASSETS } from "@/content/companies";
import { AUTHORITIES } from "@/content/regulation";
import { getDb } from "@/db";
import { assets, dividends, financials, journal, MARKETS, portfolios, prices, regulationChecks, trades } from "@/db/schema";
import { today } from "@/lib/dates";
import { replay } from "@/lib/investing";
import { action, f, jsonRows, UserError } from "../action";
import { assertOwned } from "../owned";

const market = z.enum(MARKETS);
const source = f.text("Source", 300);
const symbol = z.string().trim().toUpperCase().regex(/^[A-Z0-9.\-]{1,12}$/, "Use a ticker of up to 12 letters or digits.");

export const addAsset = action(z.object({ market, symbol, name: f.text("Name"), sector: f.optionalText("Sector", 80) }), async (input, user) => {
  const [row] = await (await getDb()).insert(assets).values({ ...input, userId: user.id }).onConflictDoNothing().returning({ id: assets.id });
  if (!row) throw new UserError(`${input.symbol} is already on your watchlist.`);
  return `${input.symbol} added to the watchlist.`;
});
export const saveThesis = action(z.object({ id: f.id, name: f.text("Name"), sector: f.optionalText("Sector", 80), thesis: f.optionalText("Investment case", 20_000) }), async ({ id, ...input }, user) => {
  await (await getDb()).update(assets).set(input).where(and(eq(assets.id, id), eq(assets.userId, user.id)));
  return "Profile saved.";
});
export const deleteAsset = action(z.object({ id: f.id, market }), async ({ id, market }, user) => {
  const db = await getDb();
  const [used] = await db.select({ id: trades.id }).from(trades).where(and(eq(trades.assetId, id), eq(trades.userId, user.id))).limit(1);
  if (used) throw new UserError("A simulated portfolio contains trades in this asset. Delete those trades first.");
  await db.delete(assets).where(and(eq(assets.id, id), eq(assets.userId, user.id)));
  redirect(`/invest/${market}`);
});

type PriceRow = { date: string; close: number };
async function upsertPrices(userId: string, assetId: string, rows: PriceRow[], source: string) {
  const unique = [...new Map(rows.map((r) => [r.date, r])).values()];
  await (await getDb()).transaction(async (tx) => {
    for (let i = 0; i < unique.length; i += 500) {
      await tx.insert(prices).values(unique.slice(i, i + 500).map((r) => ({ ...r, source, assetId, userId })))
        .onConflictDoUpdate({ target: [prices.assetId, prices.date], set: { close: sql`excluded.close`, source: sql`excluded.source` } });
    }
  });
  return unique.length;
}
const pastDate = f.date().refine((d) => d <= today(), "A price cannot be in the future.");

export const addPrice = action(z.object({ assetId: f.id, date: pastDate, close: f.positive("Price"), source }), async ({ assetId, source, ...row }, user) => {
  await assertOwned(assets, assetId, user.id, "asset");
  await upsertPrices(user.id, assetId, [row], source);
  return "Price saved.";
});
export const importPrices = action(z.object({ assetId: f.id, source, rows: jsonRows(z.object({ date: pastDate, close: z.number().positive().max(1e15) })) }), async ({ assetId, source, rows }, user) => {
  await assertOwned(assets, assetId, user.id, "asset");
  return `${await upsertPrices(user.id, assetId, rows, source)} daily prices imported.`;
});

/** Downloads one year of daily prices from CoinGecko, only when the user asks for it. */
export const fetchCryptoPrices = action(z.object({ assetId: f.id }), async ({ assetId }, user) => {
  const [asset] = await (await getDb()).select().from(assets).where(and(eq(assets.id, assetId), eq(assets.userId, user.id)));
  const coin = CRYPTO_ASSETS.find((c) => c.symbol === asset?.symbol)?.coingecko;
  if (!asset || asset.market !== "crypto" || !coin) throw new UserError("Automatic prices are available for BTC and ETH only. Import a CSV file for other assets.");
  const base = process.env.COINGECKO_BASE_URL || "https://api.coingecko.com/api/v3";
  const key = process.env.COINGECKO_API_KEY;
  let body: unknown;
  try {
    const response = await fetch(`${base}/coins/${coin}/market_chart?vs_currency=usd&days=365&interval=daily`, { headers: key ? { "x-cg-demo-api-key": key } : {}, signal: AbortSignal.timeout(15_000), cache: "no-store" });
    if (!response.ok) throw new Error(`status ${response.status}`);
    body = await response.json();
  } catch (error) {
    console.error("CoinGecko:", error);
    throw new UserError("CoinGecko did not answer. No prices were changed. Try again later, add a free demo key, or import a CSV file.");
  }
  const parsed = z.object({ prices: z.array(z.tuple([z.number(), z.number().positive()])).min(1) }).safeParse(body);
  if (!parsed.success) throw new UserError("CoinGecko sent data in an unexpected format. No prices were changed.");
  // Each point is taken at 00:00 UTC, so it is the close of the day before. The last point is a live price and is left out, even just after midnight.
  const day = 86_400_000;
  const rows = parsed.data.prices.filter(([at], i, all) => at % day < (i === all.length - 1 ? 1 : 3_600_000)).map(([at, close]) => ({ date: new Date(Math.floor(at / day) * day - day).toISOString().slice(0, 10), close }));
  if (!rows.length) throw new UserError("CoinGecko sent no daily prices. Nothing was changed.");
  const n = await upsertPrices(user.id, assetId, rows, `CoinGecko, downloaded ${today()}`);
  return `${n} daily closes in USD downloaded from CoinGecko.`;
});

const big = (label: string, min = -1e15) => f.optionalNumber(label, min);
export const saveFinancials = action(
  z.object({ assetId: f.id, year: f.number("Year", 1990, 2100).pipe(z.number().int()), revenue: big("Revenue"), netIncome: big("Net income"), equity: big("Equity"), debt: big("Debt", 0), shares: big("Shares", 0), source }),
  async (input, user) => {
    await assertOwned(assets, input.assetId, user.id, "company");
    await (await getDb()).insert(financials).values({ ...input, userId: user.id }).onConflictDoUpdate({ target: [financials.assetId, financials.year], set: input });
    return `Figures for ${input.year} saved.`;
  },
);
export const deleteFinancials = action(z.object({ id: f.id }), async ({ id }, user) => {
  await (await getDb()).delete(financials).where(and(eq(financials.id, id), eq(financials.userId, user.id)));
  return "Year deleted.";
});
export const addDividend = action(z.object({ assetId: f.id, exDate: f.date("Ex-dividend date"), perShare: f.positive("Dividend"), source }), async (input, user) => {
  await assertOwned(assets, input.assetId, user.id, "company");
  await (await getDb()).insert(dividends).values({ ...input, userId: user.id });
  return "Dividend saved.";
});
export const deleteDividend = action(z.object({ id: f.id }), async ({ id }, user) => {
  await (await getDb()).delete(dividends).where(and(eq(dividends.id, id), eq(dividends.userId, user.id)));
  return "Dividend deleted.";
});

export const createPortfolio = action(z.object({ market, name: f.text("Name"), startingCash: f.positive("Starting cash", 1e12) }), async (input, user) => {
  await (await getDb()).insert(portfolios).values({ ...input, currency: input.market === "bvc" ? "MAD" : "USD", userId: user.id });
  return "Simulated portfolio created.";
});
export const deletePortfolio = action(z.object({ id: f.id }), async ({ id }, user) => {
  await (await getDb()).delete(portfolios).where(and(eq(portfolios.id, id), eq(portfolios.userId, user.id)));
  return "Simulated portfolio deleted.";
});

/** Locks the portfolio, applies a change, and undoes it if cash or holdings would ever go below zero. */
async function changeTrades(portfolioId: string, userId: string, assetId: string | null, change: (tx: Pick<Awaited<ReturnType<typeof getDb>>, "insert" | "delete">) => Promise<unknown>) {
  await (await getDb()).transaction(async (tx) => {
    const [portfolio] = await tx.select().from(portfolios).where(and(eq(portfolios.id, portfolioId), eq(portfolios.userId, userId))).for("update");
    if (!portfolio) throw new UserError("This portfolio no longer exists.");
    if (assetId) {
      const [asset] = await tx.select({ market: assets.market }).from(assets).where(and(eq(assets.id, assetId), eq(assets.userId, userId)));
      if (asset?.market !== portfolio.market) throw new UserError("This asset does not belong to the portfolio's market.");
    }
    await change(tx);
    const all = await tx.select().from(trades).where(eq(trades.portfolioId, portfolioId)).orderBy(asc(trades.date), asc(trades.createdAt));
    const { error } = replay(portfolio.startingCash, all);
    if (error) throw new UserError(error);
  });
}
export const addTrade = action(
  z.object({ portfolioId: f.id, assetId: f.id, side: z.enum(["buy", "sell"]), date: pastDate, quantity: f.positive("Quantity", 1e12), price: f.positive("Price", 1e12), fee: f.number("Fee").default(0) }),
  async (input, user) => {
    await changeTrades(input.portfolioId, user.id, input.assetId, (tx) => tx.insert(trades).values({ ...input, userId: user.id }));
    return "Simulated trade recorded.";
  },
);
export const deleteTrade = action(z.object({ id: f.id, portfolioId: f.id }), async ({ id, portfolioId }, user) => {
  await changeTrades(portfolioId, user.id, null, (tx) => tx.delete(trades).where(and(eq(trades.id, id), eq(trades.portfolioId, portfolioId), eq(trades.userId, user.id))));
  return "Simulated trade deleted.";
});

export const saveJournal = action(
  z.object({ id: f.optionalId, market, date: f.date(), symbol: f.optionalText("Symbol", 12), title: f.text("Title"), reasoning: f.text("Reasoning", 10_000), emotion: f.optionalText("Emotion", 100), resultR: f.optionalNumber("Result", -1000, 1000), mistake: f.optionalText("Mistake", 200), lesson: f.optionalText("Lesson", 5000) }),
  async ({ id, ...input }, user) => {
    const db = await getDb();
    const values = { ...input, symbol: input.symbol.toUpperCase() };
    if (id) await db.update(journal).set(values).where(and(eq(journal.id, id), eq(journal.userId, user.id)));
    else await db.insert(journal).values({ ...values, userId: user.id });
    return "Journal entry saved.";
  },
);
export const deleteJournal = action(z.object({ id: f.id }), async ({ id }, user) => {
  await (await getDb()).delete(journal).where(and(eq(journal.id, id), eq(journal.userId, user.id)));
  return "Journal entry deleted.";
});

export const addRegulationCheck = action(
  z.object({ authority: z.string().refine((a) => AUTHORITIES.some((x) => x.id === a), "Choose an authority."), date: pastDate, finding: f.text("What you found", 3000), url: z.union([z.literal(""), z.url({ protocol: /^https?$/, error: "Enter a full web address, starting with https://." })]).default("") }),
  async (input, user) => {
    await (await getDb()).insert(regulationChecks).values({ ...input, userId: user.id });
    return "Check recorded.";
  },
);
export const deleteRegulationCheck = action(z.object({ id: f.id }), async ({ id }, user) => {
  await (await getDb()).delete(regulationChecks).where(and(eq(regulationChecks.id, id), eq(regulationChecks.userId, user.id)));
  return "Check deleted.";
});
