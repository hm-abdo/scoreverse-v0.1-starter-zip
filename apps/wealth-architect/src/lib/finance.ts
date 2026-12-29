export type TransactionKind = "business_income" | "other_income" | "business_expense" | "personal_expense" | "savings" | "investment";
export const KIND_LABELS: Record<TransactionKind, string> = {
  business_income: "Business income",
  other_income: "Other income",
  business_expense: "Business expense",
  personal_expense: "Personal expense",
  savings: "Savings",
  investment: "Investment",
};
export const KINDS = Object.keys(KIND_LABELS) as TransactionKind[];

export type Totals = Record<TransactionKind, number>;
export const emptyTotals = (): Totals => ({ business_income: 0, other_income: 0, business_expense: 0, personal_expense: 0, savings: 0, investment: 0 });

export function totals(rows: { kind: TransactionKind; amount: number }[]): Totals {
  const out = emptyTotals();
  for (const row of rows) out[row.kind] += row.amount;
  return out;
}
export const income = (t: Totals) => t.business_income + t.other_income;
export const expenses = (t: Totals) => t.business_expense + t.personal_expense;
export const profit = (t: Totals) => t.business_income - t.business_expense;
/** What was set aside: money moved to savings or investments. */
export const setAside = (t: Totals) => t.savings + t.investment;
/** Income that was neither spent nor set aside. */
export const unallocated = (t: Totals) => income(t) - expenses(t) - setAside(t);

export const ASSET_CATEGORIES = ["Cash", "Savings", "Shares and funds", "Crypto-assets", "Rental property", "Home", "Business", "Vehicle", "Money owed to me", "Other"];
export const LIABILITY_CATEGORIES = ["Mortgage", "Consumer credit", "Business loan", "Tax due", "Family loan", "Other"];
/** Assets that can produce income or growth. They count towards financial independence. */
export const PRODUCTIVE = new Set(["Savings", "Shares and funds", "Crypto-assets", "Rental property", "Business"]);
export const INVESTED = new Set(["Shares and funds", "Crypto-assets"]);

export function balance(items: { type: "asset" | "liability"; category: string; value: number }[]) {
  const sum = (keep: (i: (typeof items)[number]) => boolean) => items.filter(keep).reduce((s, i) => s + i.value, 0);
  const assets = sum((i) => i.type === "asset");
  const liabilities = sum((i) => i.type === "liability");
  return {
    assets,
    liabilities,
    netWorth: assets - liabilities,
    productive: sum((i) => i.type === "asset" && PRODUCTIVE.has(i.category)),
    invested: sum((i) => i.type === "asset" && INVESTED.has(i.category)),
  };
}

/** Capital whose yearly withdrawal covers the spending. */
export const independenceTarget = (monthlySpending: number, withdrawalRatePercent: number) =>
  withdrawalRatePercent > 0 ? (monthlySpending * 12) / (withdrawalRatePercent / 100) : 0;

export type Projection = { points: { year: number; value: number }[]; monthsToTarget: number | null };
/** Month-by-month growth at a constant real return. A planning aid, never a forecast. */
export function projectIndependence(start: number, monthlySaving: number, realReturnPercent: number, target: number, maxYears = 60, chartYears = 10): Projection {
  const rate = (1 + realReturnPercent / 100) ** (1 / 12) - 1;
  let value = start;
  let monthsToTarget: number | null = target > 0 && start >= target ? 0 : null;
  const points = [{ year: 0, value }];
  for (let m = 1; m <= maxYears * 12; m++) {
    value = value * (1 + rate) + monthlySaving;
    if (monthsToTarget === null && target > 0 && value >= target) monthsToTarget = m;
    if (m % 12 === 0 && m <= chartYears * 12) points.push({ year: m / 12, value });
  }
  return { points, monthsToTarget };
}
