import { after } from "next/server";
import { z } from "zod";
import { UserError } from "@/server/action";
import { say, startThread, work } from "@/server/agent/loop";
import { mentorEnabled } from "@/server/mentor";
import { guard, problem } from "@/server/route";

export const maxDuration = 300;
const body = z.object({ threadId: z.uuid().nullable(), skill: z.string().max(40).nullable().default(null), message: z.string().trim().max(30_000, "This message is too long (30,000 characters at most).") });

/** Gives the agent a message, or lets it try again when the message is empty. The page follows the work by asking for the conversation. */
export async function POST(request: Request) {
  const g = await guard(request);
  if ("response" in g) return g.response;
  if (!mentorEnabled()) return problem("The agent needs ANTHROPIC_API_KEY on the server.", 503);
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) return problem(input.error.issues[0]!.message);
  const { threadId, message, skill } = input.data;
  if (!threadId && !message) return problem("Write a message first.");
  try {
    const thread = threadId ? await say(threadId, g.user.id, message || null, skill) : await startThread(g.user.id, message, "chat", message, skill);
    after(() => work(thread));
    return Response.json({ id: thread.id });
  } catch (e) {
    if (e instanceof UserError) return problem(e.message, 409);
    throw e;
  }
}
