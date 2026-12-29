import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { automationRuns } from "@/db/schema";
import { guard, problem } from "@/server/route";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await guard(request);
  if ("response" in g) return g.response;
  const { id } = await params;
  const [run] = z.uuid().safeParse(id).success ? await (await getDb()).select().from(automationRuns).where(and(eq(automationRuns.id, id), eq(automationRuns.userId, g.user.id))) : [];
  return run ? Response.json(run, { headers: { "Cache-Control": "no-store" } }) : problem("This run no longer exists.", 404);
}
