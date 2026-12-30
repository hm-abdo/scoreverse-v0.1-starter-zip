import "server-only";
import { randomUUID } from "node:crypto";
import { eq, getTableColumns } from "drizzle-orm";
import type { AnyPgColumn, PgTable } from "drizzle-orm/pg-core";
import { getDb } from "@/db";
import * as s from "@/db/schema";
import { UserError } from "./action";

/** Every table with personal records, parents first. Password, sessions and login attempts are left out on purpose, and so are run histories and saved keys of automations. */
const TABLES: Record<string, PgTable & { userId: AnyPgColumn }> = {
  settings: s.settings, lessonProgress: s.lessonProgress, quizAttempts: s.quizAttempts, studySessions: s.studySessions, certificates: s.certificates, milestones: s.milestones,
  projects: s.projects, tasks: s.tasks, projectFiles: s.projectFiles, ventures: s.ventures, ventureDocs: s.ventureDocs,
  transactions: s.transactions, balanceItems: s.balanceItems, netWorthHistory: s.netWorthHistory, monthlyTargets: s.monthlyTargets, goals: s.goals,
  assets: s.assets, prices: s.prices, financials: s.financials, dividends: s.dividends, portfolios: s.portfolios, trades: s.trades, journal: s.journal, regulationChecks: s.regulationChecks,
  automations: s.automations,
  mentorThreads: s.mentorThreads, mentorMessages: s.mentorMessages,
  agentSkills: s.agentSkills, agentThreads: s.agentThreads, agentMessages: s.agentMessages, agentActions: s.agentActions,
};
const REFERENCES = new Set(["projectId", "ventureId", "assetId", "portfolioId", "threadId"]);
const APP = "wealth-architect-2036";

export async function createBackup(userId: string) {
  const db = await getDb();
  const tables: Record<string, unknown[]> = {};
  for (const [name, table] of Object.entries(TABLES)) {
    const rows = (await db.select().from(table as PgTable).where(eq(table.userId, userId))) as Record<string, unknown>[];
    tables[name] = rows.map(({ userId: _, ...row }) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, Buffer.isBuffer(v) ? v.toString("base64") : v])));
  }
  return { app: APP, version: 1, exportedAt: new Date().toISOString(), tables };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Replaces all of the user's records with those of a backup, or changes nothing if any part is invalid. */
export async function restoreBackup(userId: string, backup: unknown) {
  if (!isObject(backup) || backup.app !== APP || !isObject(backup.tables)) throw new UserError("This is not a Wealth Architect backup file.");
  if (backup.version !== 1) throw new UserError("This backup was made by a newer version of the app. Update the app first.");
  const source = backup.tables;
  if (!Array.isArray(source.settings) || source.settings.length !== 1) throw new UserError("The backup is damaged. Nothing was changed.");
  // New ids let a backup be restored into any account without clashing with existing records.
  const ids = new Map<string, string>();
  const invalid = () => new UserError("The backup is damaged. Nothing was changed.");
  const prepared: [PgTable & { userId: AnyPgColumn }, Record<string, unknown>[]][] = [];
  let total = 0;
  for (const [name, table] of Object.entries(TABLES)) {
    const rows = source[name] ?? [];
    if (!Array.isArray(rows)) throw invalid();
    const columns = getTableColumns(table) as Record<string, AnyPgColumn>;
    prepared.push([table, rows.map((row) => {
      if (!isObject(row)) throw invalid();
      const out: Record<string, unknown> = {};
      for (const [key, column] of Object.entries(columns)) {
        let value = row[key];
        if (key === "userId") value = userId;
        else if (value === undefined) continue;
        else if (value !== null) {
          if (key === "id") { const fresh = randomUUID(); ids.set(String(value), fresh); value = fresh; }
          else if (REFERENCES.has(key)) { value = ids.get(String(value)); if (!value) throw invalid(); }
          else if (column.columnType === "PgTimestamp") { value = new Date(String(value)); if (Number.isNaN((value as Date).getTime())) throw invalid(); }
          else if (column.columnType === "PgCustomColumn") value = Buffer.from(String(value), "base64");
          else if (column.columnType === "PgJsonb") { if (typeof value !== "object") throw invalid(); }
          else if (column.enumValues?.length && !column.enumValues.includes(String(value))) throw invalid();
        }
        out[key] = value;
      }
      // Two installations must not both send the same emails, so automations come back switched off.
      if (name === "automations") Object.assign(out, { enabled: false, nextRunAt: null });
      // For the same reason, nothing the agent had prepared is carried out after a restore.
      if (name === "agentThreads") Object.assign(out, { status: "idle", worker: null, error: null });
      if (name === "agentActions" && ["pending", "approved", "running"].includes(String(out.status))) Object.assign(out, { status: "declined", result: "Not carried out, because a backup was restored." });
      return out;
    })]);
    total += rows.length;
  }
  try {
    await (await getDb()).transaction(async (tx) => {
      for (const [table] of [...prepared].reverse()) await tx.delete(table as PgTable).where(eq(table.userId, userId));
      for (const [table, rows] of prepared) for (let i = 0; i < rows.length; i += 200) await tx.insert(table as PgTable).values(rows.slice(i, i + 200));
    });
  } catch (error) {
    console.error("Restore:", error);
    throw invalid();
  }
  return total;
}
