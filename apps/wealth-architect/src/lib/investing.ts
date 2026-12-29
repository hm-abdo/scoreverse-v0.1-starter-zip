export type Trade = { id: string; assetId: string; side: "buy" | "sell"; date: string; quantity: number; price: number; fee: number };
export type Position = { assetId: string; quantity: number; cost: number };
export type PricePoint = { date: string; close: number };

/** Tolerance for binary rounding on quantities with up to 10 decimals. */
const EPS = 1e-9;

export type Ledger = { cash: number; positions: Position[]; realized: number; fees: number };

/** Replays simulated trades in order. Returns an error text if cash or holdings would go below zero at any moment. */
export function replay(startingCash: number, trades: Trade[]): { ledger: Ledger; error: string | null } {
  let cash = startingCash;
  let realized = 0;
  let fees = 0;
  let error: string | null = null;
  const held = new Map<string, Position>();
  for (const t of sortTrades(trades)) {
    const p = held.get(t.assetId) ?? { assetId: t.assetId, quantity: 0, cost: 0 };
    const gross = t.quantity * t.price;
    fees += t.fee;
    if (t.side === "buy") {
      cash -= gross + t.fee;
      p.quantity += t.quantity;
      p.cost += gross + t.fee;
      if (cash < -0.005) error ??= `Not enough simulated cash on ${t.date}: this trade needs ${(-cash).toFixed(2)} more.`;
    } else {
      if (t.quantity > p.quantity + EPS) error ??= `On ${t.date} the portfolio holds ${Number(p.quantity.toFixed(10))}, which is less than the ${t.quantity} sold.`;
      const share = p.quantity > 0 ? Math.min(1, t.quantity / p.quantity) : 0;
      const cost = p.cost * share;
      realized += gross - t.fee - cost;
      cash += gross - t.fee;
      p.quantity -= t.quantity;
      p.cost -= cost;
      if (p.quantity <= EPS) { p.quantity = 0; p.cost = 0; }
    }
    held.set(t.assetId, p);
  }
  return { ledger: { cash, positions: [...held.values()].filter((p) => p.quantity > 0), realized, fees }, error };
}

/** Date order; trades of the same day keep the order in which they were entered. */
export const sortTrades = <T extends Trade>(trades: T[]): T[] =>
  trades.map((t, i) => [t, i] as const).sort(([a, i], [b, j]) => a.date.localeCompare(b.date) || i - j).map(([t]) => t);

export function lastOnOrBefore(prices: PricePoint[], date: string): PricePoint | null {
  let lo = 0;
  let hi = prices.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (prices[mid]!.date <= date) lo = mid + 1;
    else hi = mid;
  }
  return prices[lo - 1] ?? null;
}

/** Value after each day that has a price or a trade. Uses the last trade price until a market price exists. */
export function valueHistory(startingCash: number, trades: Trade[], prices: Map<string, PricePoint[]>): { date: string; value: number }[] {
  const ordered = sortTrades(trades);
  const first = ordered[0]?.date;
  if (!first) return [];
  const dates = new Set(ordered.map((t) => t.date));
  for (const id of new Set(ordered.map((t) => t.assetId))) for (const p of prices.get(id) ?? []) if (p.date >= first) dates.add(p.date);
  const qty = new Map<string, number>();
  const lastTrade = new Map<string, PricePoint>();
  let cash = startingCash;
  let next = 0;
  return [...dates].sort().map((date) => {
    for (; next < ordered.length && ordered[next]!.date <= date; next++) {
      const t = ordered[next]!;
      const sign = t.side === "buy" ? 1 : -1;
      cash -= sign * t.quantity * t.price + t.fee;
      qty.set(t.assetId, (qty.get(t.assetId) ?? 0) + sign * t.quantity);
      lastTrade.set(t.assetId, { date: t.date, close: t.price });
    }
    let value = cash;
    for (const [id, q] of qty) if (q > EPS) value += q * latestKnown(lastOnOrBefore(prices.get(id) ?? [], date), lastTrade.get(id) ?? null)!.close;
    return { date, value };
  });
}

/** The more recent of a market price and a trade price; the market price wins on the same day. */
export function latestKnown(market: PricePoint | null, trade: PricePoint | null): PricePoint | null {
  if (!market || !trade) return market ?? trade;
  return trade.date > market.date ? trade : market;
}

export function maxDrawdown(values: number[]): number {
  let peak = -Infinity;
  let worst = 0;
  for (const v of values) {
    peak = Math.max(peak, v);
    if (peak > 0) worst = Math.max(worst, (peak - v) / peak);
  }
  return worst;
}

/** Yearly standard deviation of returns, from closes in order. */
export function annualVolatility(closes: number[], periodsPerYear: number): number | null {
  if (closes.length < 20) return null;
  const r = closes.slice(1).map((c, i) => Math.log(c / closes[i]!));
  const mean = r.reduce((a, b) => a + b, 0) / r.length;
  return Math.sqrt(r.reduce((a, b) => a + (b - mean) ** 2, 0) / (r.length - 1)) * Math.sqrt(periodsPerYear);
}

export function sma(values: number[], length: number): (number | null)[] {
  let sum = 0;
  return values.map((v, i) => {
    sum += v - (i >= length ? values[i - length]! : 0);
    return i >= length - 1 ? sum / length : null;
  });
}

export type Backtest = {
  points: { date: string; strategy: number; hold: number }[];
  strategyReturn: number;
  holdReturn: number;
  strategyDrawdown: number;
  holdDrawdown: number;
  roundTrips: number;
  wins: number;
};
/**
 * Moving-average crossover, long or in cash. The signal uses one close and is executed at the NEXT close,
 * and both the strategy and buy-and-hold start on the first day when the strategy could trade.
 */
export function backtestCrossover(prices: PricePoint[], fast: number, slow: number, feePercent: number): Backtest | null {
  if (fast >= slow || prices.length < slow + 2) return null;
  const closes = prices.map((p) => p.close);
  const f = sma(closes, fast);
  const s = sma(closes, slow);
  const keep = 1 - feePercent / 100;
  const start = slow;
  let cash = 100;
  let units = 0;
  let entryValue = 0;
  let roundTrips = 0;
  let wins = 0;
  const holdUnits = (100 * keep) / closes[start]!;
  const points: Backtest["points"] = [];
  for (let i = start; i < prices.length; i++) {
    const wantIn = f[i - 1]! > s[i - 1]!;
    if (wantIn && units === 0) {
      entryValue = cash;
      units = (cash * keep) / closes[i]!;
      cash = 0;
    } else if (!wantIn && units > 0) {
      cash = units * closes[i]! * keep;
      units = 0;
      roundTrips++;
      if (cash > entryValue) wins++;
    }
    points.push({ date: prices[i]!.date, strategy: cash + units * closes[i]!, hold: holdUnits * closes[i]! });
  }
  const end = points[points.length - 1]!;
  return {
    points,
    strategyReturn: end.strategy / 100 - 1,
    holdReturn: end.hold / 100 - 1,
    strategyDrawdown: maxDrawdown([100, ...points.map((p) => p.strategy)]),
    holdDrawdown: maxDrawdown([100, ...points.map((p) => p.hold)]),
    roundTrips,
    wins,
  };
}

export type FinancialYear = { year: number; revenue: number | null; netIncome: number | null; equity: number | null; debt: number | null; shares: number | null };
const div = (a: number | null | undefined, b: number | null | undefined) => (a == null || b == null || b === 0 ? null : a / b);
/** Ratios are null when an input is missing. P/E and ROE are also null when they would be meaningless. */
export function ratios(fin: FinancialYear, price: number | null, dividendsPerShare: number | null) {
  const marketCap = price != null && fin.shares != null ? price * fin.shares : null;
  const eps = div(fin.netIncome, fin.shares);
  return {
    marketCap,
    eps,
    pe: eps != null && eps > 0 ? div(price, eps) : null,
    pb: fin.equity != null && fin.equity > 0 ? div(marketCap, fin.equity) : null,
    roe: fin.equity != null && fin.equity > 0 ? div(fin.netIncome, fin.equity) : null,
    netMargin: div(fin.netIncome, fin.revenue),
    debtToEquity: fin.equity != null && fin.equity > 0 ? div(fin.debt, fin.equity) : null,
    yield: div(dividendsPerShare, price),
    payout: eps != null && eps > 0 ? div(dividendsPerShare, eps) : null,
  };
}

/** Spot position size: never more than the available capital, and no leverage. */
export function positionSize(capital: number, riskPercent: number, entry: number, stop: number) {
  const perUnit = entry - stop;
  if (!(capital > 0 && riskPercent > 0 && entry > 0 && stop >= 0 && perUnit > 0)) return null;
  const byRisk = (capital * riskPercent) / 100 / perUnit;
  const quantity = Math.min(byRisk, capital / entry);
  return { quantity, cost: quantity * entry, loss: quantity * perUnit, capped: byRisk > capital / entry };
}

export function expectancy(results: number[]) {
  if (!results.length) return null;
  const wins = results.filter((r) => r > 0);
  return { count: results.length, winRate: wins.length / results.length, average: results.reduce((a, b) => a + b, 0) / results.length };
}
