export type PricingInput = { hours: number; hourlyCost: number; otherCosts: number; monthlyValue: number; margin: number };
/** Floor from costs, and a value-based range that leaves the customer clearly ahead (10–25% of a year's value). */
export function pricing({ hours, hourlyCost, otherCosts, monthlyValue, margin }: PricingInput) {
  const cost = hours * hourlyCost + otherCosts;
  const yearlyValue = monthlyValue * 12;
  return {
    cost,
    floor: margin < 100 ? cost / (1 - margin / 100) : null,
    valueLow: yearlyValue * 0.1,
    valueHigh: yearlyValue * 0.25,
    yearlyValue,
  };
}
export const paybackMonths = (price: number, monthlyValue: number) => (monthlyValue > 0 ? price / monthlyValue : null);

export type ProjectionInput = { startCustomers: number; newPerMonth: number; growth: number; churn: number; revenuePerCustomer: number; costPerCustomer: number; fixedCosts: number; acquisitionCost: number };
export function projectRevenue(p: ProjectionInput, months = 24) {
  let customers = p.startCustomers;
  let added = p.newPerMonth;
  let cumulative = 0;
  return Array.from({ length: months }, (_, i) => {
    customers = customers * (1 - p.churn / 100) + added;
    const revenue = customers * p.revenuePerCustomer;
    const costs = customers * p.costPerCustomer + p.fixedCosts + added * p.acquisitionCost;
    cumulative += revenue - costs;
    added *= 1 + p.growth / 100;
    return { month: i + 1, customers, revenue, costs, profit: revenue - costs, cumulative };
  });
}
export function unitEconomics(p: ProjectionInput) {
  const margin = p.revenuePerCustomer - p.costPerCustomer;
  return {
    ltv: p.churn > 0 ? margin / (p.churn / 100) : null,
    ltvToCac: p.churn > 0 && p.acquisitionCost > 0 ? margin / (p.churn / 100) / p.acquisitionCost : null,
    payback: margin > 0 ? p.acquisitionCost / margin : null,
  };
}

export type FunnelStage = { name: string; count: number };
export function funnel(stages: FunnelStage[], spend: number, orderValue: number) {
  const steps = stages.map((s, i) => ({ ...s, fromPrevious: i === 0 || !stages[i - 1]!.count ? null : s.count / stages[i - 1]!.count, fromFirst: stages[0]!.count ? s.count / stages[0]!.count : null }));
  const customers = stages[stages.length - 1]?.count ?? 0;
  const rated = steps.filter((s) => s.fromPrevious !== null);
  const weakest = rated.length ? rated.reduce((a, b) => (b.fromPrevious! < a.fromPrevious! ? b : a)) : null;
  return { steps, weakest, costPerCustomer: customers ? spend / customers : null, revenue: customers * orderValue, result: customers * orderValue - spend };
}
