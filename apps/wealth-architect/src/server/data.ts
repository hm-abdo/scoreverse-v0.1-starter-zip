import "server-only";
import { and, asc, desc, eq, gte, inArray, isNotNull } from "drizzle-orm";
import { cache } from "react";
import { DEFAULT_ALLOCATION } from "@/content";
import { getDb } from "@/db";
import * as s from "@/db/schema";
import { addDays, today } from "@/lib/dates";
import { balance } from "@/lib/finance";
import { latestKnown, replay, type PricePoint } from "@/lib/investing";

/* Read helpers shared by several pages. cache() runs each at most once per request. */

export const getSettings = cache(async (userId: string) => {
  const [row] = await (await getDb()).select().from(s.settings).where(eq(s.settings.userId, userId));
  return row ?? { userId, allocation: DEFAULT_ALLOCATION as Record<string, number>, weeklyHours: 10, currency: "MAD", fiMonthlySpending: 0, withdrawalRate: 3.5 };
});

export const getLearning = cache(async (userId: string) => {
  const db = await getDb();
  const [lessons, attempts, study] = await Promise.all([
    db.select({ id: s.lessonProgress.lessonId, at: s.lessonProgress.completedAt }).from(s.lessonProgress).where(and(eq(s.lessonProgress.userId, userId), isNotNull(s.lessonProgress.completedAt))),
    db.select().from(s.quizAttempts).where(eq(s.quizAttempts.userId, userId)).orderBy(asc(s.quizAttempts.createdAt)),
    db.select().from(s.studySessions).where(eq(s.studySessions.userId, userId)).orderBy(desc(s.studySessions.date)),
  ]);
  const best = new Map<string, number>();
  const latest = new Map<string, (typeof attempts)[number]>();
  for (const a of attempts) {
    best.set(a.moduleId, Math.max(best.get(a.moduleId) ?? 0, a.score / a.total));
    latest.set(a.moduleId, a);
  }
  const since = addDays(today(), -27);
  const recent: Record<string, number> = {};
  for (const x of study) if (x.date >= since) recent[x.pillar] = (recent[x.pillar] ?? 0) + x.minutes;
  return { done: new Set(lessons.map((l) => l.id)), lessons, best, latest, attempts, study, recent, totalMinutes: study.reduce((sum, x) => sum + x.minutes, 0) };
});

export const getTransactions = cache(async (userId: string, since?: string) =>
  (await getDb()).select().from(s.transactions)
    .where(and(eq(s.transactions.userId, userId), since ? gte(s.transactions.date, since) : undefined))
    .orderBy(desc(s.transactions.date), desc(s.transactions.createdAt)));

export const getBalance = cache(async (userId: string) => {
  const items = await (await getDb()).select().from(s.balanceItems).where(eq(s.balanceItems.userId, userId)).orderBy(asc(s.balanceItems.type), desc(s.balanceItems.value));
  return { items, ...balance(items) };
});

/** Goals with their current value: read from real records, or typed by the user for manual goals. */
export const getGoals = cache(async (userId: string) => {
  const month = today().slice(0, 7);
  const [rows, bal, tx] = await Promise.all([
    (await getDb()).select().from(s.goals).where(eq(s.goals.userId, userId)),
    getBalance(userId),
    getTransactions(userId, `${month}-01`),
  ]);
  const revenue = tx.filter((t) => t.kind === "business_income" && t.date.startsWith(month)).reduce((sum, t) => sum + t.amount, 0);
  return rows.map((g) => ({ ...g, value: { net_worth: bal.netWorth, invested_assets: bal.invested, business_revenue_month: revenue, manual: g.current }[g.metric] }));
});

export const getMarket = cache(async (userId: string, market: "bvc" | "crypto") => {
  const db = await getDb();
  const assets = await db.select().from(s.assets).where(and(eq(s.assets.userId, userId), eq(s.assets.market, market))).orderBy(asc(s.assets.symbol));
  const ids = assets.map((a) => a.id);
  const [priceRows, portfolios, tradeRows] = await Promise.all([
    ids.length ? db.select().from(s.prices).where(inArray(s.prices.assetId, ids)).orderBy(asc(s.prices.date)) : [],
    db.select().from(s.portfolios).where(and(eq(s.portfolios.userId, userId), eq(s.portfolios.market, market))).orderBy(asc(s.portfolios.createdAt)),
    ids.length ? db.select().from(s.trades).where(inArray(s.trades.assetId, ids)).orderBy(asc(s.trades.date), asc(s.trades.createdAt)) : [],
  ]);
  const prices = new Map<string, (PricePoint & { source: string })[]>();
  for (const p of priceRows) prices.set(p.assetId, [...(prices.get(p.assetId) ?? []), { date: p.date, close: p.close, source: p.source }]);
  return { assets, prices, portfolios, trades: tradeRows, valued: portfolios.map((p) => valuePortfolio(p, tradeRows.filter((t) => t.portfolioId === p.id), prices)) };
});

type Market = Awaited<ReturnType<typeof getMarket>>;
export type MarketAsset = Market["assets"][number];

function valuePortfolio(portfolio: typeof s.portfolios.$inferSelect, trades: (typeof s.trades.$inferSelect)[], prices: Map<string, PricePoint[]>) {
  const { ledger } = replay(portfolio.startingCash, trades);
  const positions = ledger.positions.map((p) => {
    const own = trades.filter((t) => t.assetId === p.assetId);
    const last = own[own.length - 1]!;
    const market = prices.get(p.assetId)?.at(-1) ?? null;
    const quote = latestKnown(market, { date: last.date, close: last.price })!;
    return { ...p, price: quote.close, priceDate: quote.date, fromTrade: quote !== market, value: p.quantity * quote.close };
  });
  const value = ledger.cash + positions.reduce((sum, p) => sum + p.value, 0);
  return { portfolio, trades, ledger, positions, value, result: value - portfolio.startingCash };
}

/** Open tasks with a date first, then by age. */
export const getTasks = cache(async (userId: string) =>
  (await getDb()).select().from(s.tasks).where(eq(s.tasks.userId, userId)).orderBy(asc(s.tasks.due), asc(s.tasks.createdAt)));

export const getProjects = cache(async (userId: string) =>
  (await getDb()).select().from(s.projects).where(eq(s.projects.userId, userId)).orderBy(desc(s.projects.createdAt)));

export const getVentures = cache(async (userId: string) =>
  (await getDb()).select().from(s.ventures).where(eq(s.ventures.userId, userId)).orderBy(desc(s.ventures.createdAt)));

/** Actions of the agent that wait for the user's decision. */
export const getWaiting = cache(async (userId: string) =>
  (await getDb()).$count(s.agentActions, and(eq(s.agentActions.userId, userId), eq(s.agentActions.status, "pending"))));
