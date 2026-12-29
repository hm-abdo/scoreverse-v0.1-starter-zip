import { describe, expect, it } from "vitest";
import { DEFAULT_ALLOCATION, LESSONS, MODULES, PILLARS } from "@/content";
import { PHASES, currentPhase } from "@/content/roadmap";
import { funnel, pricing, projectRevenue, unitEconomics } from "./business";
import { detectDecimal, parseCsv, parseDay, parseNumber, toCsv } from "./csv";
import { addDays, addMonths, decadeProgress, isRealDate, lastMonths, weekStart } from "./dates";
import { balance, independenceTarget, projectIndependence, totals, unallocated } from "./finance";
import { backtestCrossover, latestKnown, maxDrawdown, positionSize, ratios, replay, sma, valueHistory, type Trade } from "./investing";
import { overallProgress, pillarStats, suggestNext, weeklyPlan } from "./learning";

const trade = (t: Partial<Trade>): Trade => ({ id: "t", assetId: "A", side: "buy", date: "2026-01-01", quantity: 1, price: 100, fee: 0, ...t });

describe("content", () => {
  it("has unique ids, measurable objectives and valid quizzes", () => {
    const ids = [...LESSONS.map((l) => l.lesson.id), ...MODULES.map((m) => m.module.id)];
    expect(new Set(ids).size).toBe(ids.length);
    for (const { lesson } of LESSONS) {
      expect(lesson.objectives.length, lesson.id).toBeGreaterThan(0);
      expect(lesson.exercise.length, lesson.id).toBeGreaterThan(40);
      expect(lesson.body.length, lesson.id).toBeGreaterThan(500);
    }
    for (const { module } of MODULES) {
      expect(module.resources.length).toBeGreaterThan(0);
      for (const question of module.quiz) {
        expect(question.options).toHaveLength(4);
        expect(new Set(question.options).size).toBe(4);
        expect(question.options[question.answer], question.prompt).toBeTruthy();
      }
    }
  });
  it("covers every level in every pillar and allocates 100%", () => {
    for (const p of PILLARS) expect(new Set(p.modules.map((m) => m.level)).size, p.id).toBe(3);
    expect(Object.values(DEFAULT_ALLOCATION).reduce((a, b) => a + b)).toBe(100);
  });
  it("covers 2026 to 2036 without gaps", () => {
    PHASES.forEach((p, i) => i && expect(p.from).toBe(PHASES[i - 1]!.to + 1));
    expect(currentPhase("2027-12-31").id).toBe("foundation");
    expect(currentPhase("2028-01-01").id).toBe("creation");
    expect(currentPhase("2040-01-01").id).toBe("consolidation");
  });
});

describe("dates", () => {
  it("handles months, weeks and leap years", () => {
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(lastMonths("2026-02", 3)).toEqual(["2025-12", "2026-01", "2026-02"]);
    expect(weekStart("2026-12-27")).toBe("2026-12-21");
    expect(weekStart("2026-12-28")).toBe("2026-12-28");
    expect(isRealDate("2026-02-30")).toBe(false);
    expect(decadeProgress("2020-01-01")).toBe(0);
  });
});

describe("csv", () => {
  it("reads quotes, semicolons and line breaks inside fields", () => {
    expect(parseCsv('\uFEFFa;b\r\n"x;1";"say ""hi""\nthere"\n\n')).toEqual([["a", "b"], ["x;1", 'say "hi"\nthere']]);
  });
  it("reads French and English numbers", () => {
    expect(detectDecimal(["1 234,56", "1,234"])).toBe(",");
    expect(detectDecimal(["1,234.56"])).toBe(".");
    expect(parseNumber("1 234,56 MAD", ",")).toBe(1234.56);
    expect(parseNumber("1,234.56", ".")).toBe(1234.56);
    expect(parseNumber("-1.234,5", ",")).toBe(-1234.5);
    expect(parseNumber("(50)", ".")).toBe(-50);
    expect(parseNumber("abc", ".")).toBeNull();
    expect(parseNumber("1.2.3", ".")).toBeNull();
  });
  it("reads day-first dates and refuses impossible ones", () => {
    expect(parseDay("31/03/2026")).toBe("2026-03-31");
    expect(parseDay("2026-3-1")).toBe("2026-03-01");
    expect(parseDay("31/02/2026")).toBeNull();
    expect(parseDay("03/31/2026")).toBeNull();
  });
  it("neutralises spreadsheet formulas but keeps negative numbers", () => {
    expect(toCsv([["=1+1", -5, 'a"b']])).toBe(`'=1+1,-5,"a""b"`);
  });
});

describe("finance", () => {
  it("separates income, spending and money set aside", () => {
    const t = totals([{ kind: "business_income", amount: 1000 }, { kind: "personal_expense", amount: 300 }, { kind: "savings", amount: 200 }]);
    expect(unallocated(t)).toBe(500);
  });
  it("computes net worth and productive assets", () => {
    const b = balance([{ type: "asset", category: "Home", value: 100 }, { type: "asset", category: "Shares and funds", value: 50 }, { type: "liability", category: "Mortgage", value: 80 }]);
    expect(b).toMatchObject({ netWorth: 70, productive: 50, invested: 50 });
  });
  it("projects independence", () => {
    expect(independenceTarget(10_000, 4)).toBe(3_000_000);
    expect(projectIndependence(0, 100, 0, 1200).monthsToTarget).toBe(12);
    expect(projectIndependence(0, 0, 5, 100).monthsToTarget).toBeNull();
    // The figures quoted in the lesson on long-term investing.
    expect(projectIndependence(0, 1000, 6, 0).points[10]!.value).toBeGreaterThan(160_000);
  });
});

describe("simulated portfolios", () => {
  it("tracks average cost, fees and realised result", () => {
    const { ledger, error } = replay(1000, [trade({ quantity: 2, fee: 10 }), trade({ id: "s", side: "sell", date: "2026-02-01", price: 150, fee: 5 })]);
    expect(error).toBeNull();
    expect(ledger.cash).toBe(1000 - 210 + 145);
    expect(ledger.realized).toBe(145 - 105);
    expect(ledger.positions).toEqual([{ assetId: "A", quantity: 1, cost: 105 }]);
  });
  it("refuses overspending and short selling, also for backdated trades", () => {
    expect(replay(50, [trade({})]).error).toMatch(/cash/);
    expect(replay(1000, [trade({ date: "2026-02-01" }), trade({ side: "sell", date: "2026-01-01" })]).error).toMatch(/holds 0/);
  });
  it("closes a position made of decimal parts", () => {
    const { ledger, error } = replay(1000, [trade({ quantity: 0.1 }), trade({ quantity: 0.2 }), trade({ side: "sell", quantity: 0.3 })]);
    expect(error).toBeNull();
    expect(ledger.positions).toEqual([]);
  });
  it("values holdings with the latest known price", () => {
    const prices = new Map([["A", [{ date: "2025-12-01", close: 1 }, { date: "2026-01-03", close: 120 }]]]);
    expect(valueHistory(1000, [trade({})], prices)).toEqual([{ date: "2026-01-01", value: 1000 }, { date: "2026-01-03", value: 1020 }]);
    expect(latestKnown({ date: "2026-01-01", close: 1 }, { date: "2026-01-01", close: 2 })!.close).toBe(1);
  });
  it("measures drawdown from the peak", () => expect(maxDrawdown([100, 140, 84, 120])).toBeCloseTo(0.4));
  it("sizes positions without leverage", () => {
    expect(positionSize(10_000, 1, 50, 46)).toMatchObject({ quantity: 25, cost: 1250, loss: 100, capped: false });
    expect(positionSize(1000, 5, 100, 99)).toMatchObject({ quantity: 10, capped: true });
    expect(positionSize(1000, 1, 50, 60)).toBeNull();
  });
});

describe("analysis", () => {
  it("reproduces the ratios in the lesson", () => {
    const r = ratios({ year: 2025, revenue: 1e9, netIncome: 100e6, equity: 800e6, debt: 400e6, shares: 10e6 }, 200, 6);
    expect(r).toMatchObject({ marketCap: 2e9, eps: 10, pe: 20, pb: 2.5, roe: 0.125, payout: 0.6, debtToEquity: 0.5 });
  });
  it("shows no P/E for a loss and nothing for missing inputs", () => {
    const r = ratios({ year: 2025, revenue: null, netIncome: -5, equity: null, debt: null, shares: 10 }, 20, null);
    expect(r.pe).toBeNull();
    expect(r.pb).toBeNull();
    expect(r.netMargin).toBeNull();
  });
  it("computes moving averages", () => expect(sma([1, 2, 3, 4], 2)).toEqual([null, 1.5, 2.5, 3.5]));
  it("never trades on the close that produced the signal", () => {
    // Flat, then one jump. The signal appears at the jump, so the jump itself must not be earned.
    const prices = [10, 10, 10, 20, 20, 20].map((close, i) => ({ date: addDays("2026-01-01", i), close }));
    const r = backtestCrossover(prices, 1, 3, 0)!;
    expect(r.strategyReturn).toBe(0);
    expect(r.holdReturn).toBe(0);
    expect(backtestCrossover(prices.slice(0, 4), 1, 3, 0)).toBeNull();
  });
  it("charges fees", () => {
    const prices = Array.from({ length: 30 }, (_, i) => ({ date: addDays("2026-01-01", i), close: 100 + i }));
    expect(backtestCrossover(prices, 2, 5, 1)!.strategyReturn).toBeLessThan(backtestCrossover(prices, 2, 5, 0)!.strategyReturn);
  });
});

describe("business", () => {
  it("prices from cost and value", () => expect(pricing({ hours: 10, hourlyCost: 100, otherCosts: 0, monthlyValue: 2000, margin: 50 })).toMatchObject({ cost: 1000, floor: 2000, valueLow: 2400 }));
  it("projects customers with churn and computes LTV", () => {
    const p = { startCustomers: 100, newPerMonth: 10, growth: 0, churn: 10, revenuePerCustomer: 300, costPerCustomer: 60, fixedCosts: 0, acquisitionCost: 960 };
    expect(projectRevenue(p, 1)[0]!.customers).toBe(100);
    expect(unitEconomics({ ...p, churn: 5 })).toMatchObject({ ltv: 4800, ltvToCac: 5, payback: 4 });
  });
  it("finds the weakest funnel step", () => {
    const f = funnel([{ name: "Visit", count: 2000 }, { name: "Lead", count: 100 }, { name: "Sale", count: 10 }], 1000, 500);
    expect(f.weakest!.name).toBe("Lead");
    expect(f.costPerCustomer).toBe(100);
    expect(f.result).toBe(4000);
  });
});

describe("learning", () => {
  const all = new Set(LESSONS.map((l) => l.lesson.id));
  const perfect = new Map(MODULES.map((m) => [m.module.id, 1]));
  it("starts at zero and ends at one", () => {
    expect(overallProgress(new Set(), new Map())).toBe(0);
    expect(overallProgress(all, perfect)).toBe(1);
    expect(pillarStats(PILLARS[0]!, all, perfect)).toMatchObject({ mastery: 1, complete: true });
    expect(pillarStats(PILLARS[0]!, all, new Map()).complete).toBe(false);
  });
  it("suggests the pillar that is furthest behind the plan", () => {
    expect(suggestNext(DEFAULT_ALLOCATION, {}, new Set(), new Map())!.pillar.id).toBe("ai");
    expect(suggestNext(DEFAULT_ALLOCATION, { ai: 600 }, new Set(), new Map())!.pillar.id).toBe("sales");
    expect(suggestNext(DEFAULT_ALLOCATION, {}, all, perfect)).toBeNull();
  });
  it("splits the week by the plan", () => {
    const plan = weeklyPlan(DEFAULT_ALLOCATION, 10, new Set());
    expect(plan.map((p) => p.minutes)).toEqual([240, 150, 120, 60, 30]);
    expect(plan.every((p) => p.lessons.length > 0)).toBe(true);
  });
});
