import { and, eq } from "drizzle-orm";
import { after } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { automations } from "@/db/schema";
import { check, graphSchema, parseJson, triggerOf } from "@/lib/automation";
import { today } from "@/lib/dates";
import { UserError } from "@/server/action";
import { enqueue, execute } from "@/server/automation/engine";
import { guard, problem } from "@/server/route";

export const maxDuration = 300;

/** Runs the saved automation now, with the sample data of its start. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await guard(request);
  if ("response" in g) return g.response;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return problem("This automation no longer exists.", 404);
  const [a] = await (await getDb()).select().from(automations).where(and(eq(automations.id, id), eq(automations.userId, g.user.id)));
  const graph = graphSchema.safeParse(a?.graph);
  if (!a || !graph.success) return problem("This automation no longer exists.", 404);
  const issue = check(graph.data)[0];
  if (issue) return problem(issue.text);
  const start = triggerOf(graph.data)!;
  try {
    const run = await enqueue(id, "manual", start.type === "schedule" ? { date: today(), time: new Date().toISOString() } : { body: parseJson(start.config.sample || "{}"), query: {} });
    after(() => execute(run));
    return Response.json({ run });
  } catch (e) {
    if (e instanceof UserError) return problem(e.message, 429);
    throw e;
  }
}
