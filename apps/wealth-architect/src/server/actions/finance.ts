"use server";
import { and, eq, gte, lte } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { balanceItems, monthlyTargets, netWorthHistory, projects, TRANSACTION_KINDS, transactions, ventures } from "@/db/schema";
import { today } from "@/lib/dates";
import { balance } from "@/lib/finance";
import { action, f, jsonRows, UserError } from "../action";
import { assertOwned } from "../owned";

const kind = z.enum(TRANSACTION_KINDS, "Choose a type.");

export const saveTransaction = action(
  z.object({ id: f.optionalId, date: f.date(), kind, category: f.optionalText("Category", 80), description: f.optionalText("Description", 300), amount: f.positive("Amount"), ventureId: f.optionalId, projectId: f.optionalId }),
  async ({ id, ...input }, user) => {
    await assertOwned(ventures, input.ventureId, user.id, "business");
    await assertOwned(projects, input.projectId, user.id, "project");
    const db = await getDb();
    if (id) await db.update(transactions).set(input).where(and(eq(transactions.id, id), eq(transactions.userId, user.id)));
    else await db.insert(transactions).values({ ...input, userId: user.id });
    return "Entry saved.";
  },
);
export const deleteTransaction = action(z.object({ id: f.id }), async ({ id }, user) => {
  await (await getDb()).delete(transactions).where(and(eq(transactions.id, id), eq(transactions.userId, user.id)));
  return "Entry deleted.";
});

const importedRow = z.object({ date: f.date(), kind, category: z.string().trim().max(80).default(""), description: z.string().trim().max(300).default(""), amount: z.number().positive().max(1e15) });
export const importTransactions = action(z.object({ rows: jsonRows(importedRow) }), async ({ rows }, user) => {
  const db = await getDb();
  const dates = rows.map((r) => r.date).sort();
  const existing = await db.select().from(transactions).where(and(eq(transactions.userId, user.id), gte(transactions.date, dates[0]!), lte(transactions.date, dates.at(-1)!)));
  const key = (r: { date: string; kind: string; amount: number; description: string }) => [r.date, r.kind, r.amount.toFixed(2), r.description].join("|");
  // Counted, not just looked up: two identical coffees on one day are two entries, but importing the same file twice adds nothing.
  const seen = new Map<string, number>();
  for (const r of existing) seen.set(key(r), (seen.get(key(r)) ?? 0) + 1);
  const fresh = rows.filter((r) => {
    const n = seen.get(key(r)) ?? 0;
    if (n > 0) seen.set(key(r), n - 1);
    return n === 0;
  });
  await db.transaction(async (tx) => {
    for (let i = 0; i < fresh.length; i += 500) await tx.insert(transactions).values(fresh.slice(i, i + 500).map((r) => ({ ...r, source: "csv" as const, userId: user.id })));
  });
  const skipped = rows.length - fresh.length;
  return `${fresh.length} ${fresh.length === 1 ? "entry" : "entries"} imported.${skipped ? ` ${skipped} already existed and ${skipped === 1 ? "was" : "were"} skipped.` : ""}`;
});

/** Keeps one net worth point per day, updated whenever the balance sheet changes. */
async function recordNetWorth(userId: string) {
  const db = await getDb();
  const { assets, liabilities } = balance(await db.select().from(balanceItems).where(eq(balanceItems.userId, userId)));
  await db.insert(netWorthHistory).values({ userId, date: today(), assets, liabilities })
    .onConflictDoUpdate({ target: [netWorthHistory.userId, netWorthHistory.date], set: { assets, liabilities } });
}

export const saveBalanceItem = action(
  z.object({ id: f.optionalId, type: z.enum(["asset", "liability"]), category: f.text("Category", 60), name: f.text("Name"), value: f.number("Value"), asOf: f.date("Valuation date"), source: f.text("Source", 200) }),
  async ({ id, ...input }, user) => {
    if (input.asOf > today()) throw new UserError("The valuation date cannot be in the future.");
    const db = await getDb();
    if (id) await db.update(balanceItems).set(input).where(and(eq(balanceItems.id, id), eq(balanceItems.userId, user.id)));
    else await db.insert(balanceItems).values({ ...input, userId: user.id });
    await recordNetWorth(user.id);
    return "Saved. Today's net worth has been updated.";
  },
);
export const deleteBalanceItem = action(z.object({ id: f.id }), async ({ id }, user) => {
  await (await getDb()).delete(balanceItems).where(and(eq(balanceItems.id, id), eq(balanceItems.userId, user.id)));
  await recordNetWorth(user.id);
  return "Deleted. Today's net worth has been updated.";
});

const target = f.number("Each target").default(0);
export const saveTargets = action(
  z.object({ business_income: target, other_income: target, business_expense: target, personal_expense: target, savings: target, investment: target }),
  async (input, user) => {
    const db = await getDb();
    await db.transaction(async (tx) => {
      await tx.delete(monthlyTargets).where(eq(monthlyTargets.userId, user.id));
      const rows = TRANSACTION_KINDS.filter((k) => input[k] > 0).map((k) => ({ userId: user.id, kind: k, amount: input[k] }));
      if (rows.length) await tx.insert(monthlyTargets).values(rows);
    });
    return "Monthly targets saved.";
  },
);
