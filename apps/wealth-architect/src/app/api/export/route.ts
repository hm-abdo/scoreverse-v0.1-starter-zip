import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import * as s from "@/db/schema";
import { toCsv } from "@/lib/csv";
import { today } from "@/lib/dates";
import { KIND_LABELS } from "@/lib/finance";
import { guard, problem } from "@/server/route";

type Cell = string | number | null;
const exportsByName: Record<string, (userId: string) => Promise<Cell[][]>> = {
  async transactions(userId) {
    const rows = await (await getDb()).select().from(s.transactions).where(eq(s.transactions.userId, userId)).orderBy(asc(s.transactions.date));
    return [["Date", "Type", "Category", "Description", "Amount", "Source"], ...rows.map((r) => [r.date, KIND_LABELS[r.kind], r.category, r.description, r.amount, r.source])];
  },
  async study(userId) {
    const rows = await (await getDb()).select().from(s.studySessions).where(eq(s.studySessions.userId, userId)).orderBy(asc(s.studySessions.date));
    return [["Date", "Pillar", "Minutes", "Note"], ...rows.map((r) => [r.date, r.pillar, r.minutes, r.note])];
  },
  async trades(userId) {
    const rows = await (await getDb()).select({ t: s.trades, symbol: s.assets.symbol, portfolio: s.portfolios.name, currency: s.portfolios.currency })
      .from(s.trades).innerJoin(s.assets, eq(s.assets.id, s.trades.assetId)).innerJoin(s.portfolios, eq(s.portfolios.id, s.trades.portfolioId))
      .where(eq(s.trades.userId, userId)).orderBy(asc(s.trades.date));
    return [["SIMULATED portfolio", "Date", "Side", "Symbol", "Quantity", "Price", "Fee", "Currency"], ...rows.map((r) => [r.portfolio, r.t.date, r.t.side, r.symbol, r.t.quantity, r.t.price, r.t.fee, r.currency])];
  },
  async journal(userId) {
    const rows = await (await getDb()).select().from(s.journal).where(eq(s.journal.userId, userId)).orderBy(asc(s.journal.date));
    return [["Date", "Market", "Symbol", "Title", "Reasoning", "Emotion", "Result (R)", "Mistake", "Lesson"], ...rows.map((r) => [r.date, r.market, r.symbol, r.title, r.reasoning, r.emotion, r.resultR, r.mistake, r.lesson])];
  },
};

export async function GET(request: Request) {
  const g = await guard(request);
  if ("response" in g) return g.response;
  const what = new URL(request.url).searchParams.get("what") ?? "";
  const run = Object.hasOwn(exportsByName, what) ? exportsByName[what] : undefined;
  if (!run) return problem("Unknown export.", 404);
  return new Response(`\uFEFF${toCsv(await run(g.user.id))}`, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${what}-${today()}.csv"`, "Cache-Control": "no-store" },
  });
}
