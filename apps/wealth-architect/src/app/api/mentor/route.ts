import Anthropic from "@anthropic-ai/sdk";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { mentorMessages, mentorThreads } from "@/db/schema";
import { DEFAULT_MODEL, mentorEnabled, mentorSystem } from "@/server/mentor";
import { guard, problem } from "@/server/route";

export const maxDuration = 300;
const HISTORY = 40;

const body = z.object({ threadId: z.uuid().nullable(), projectId: z.uuid().nullable(), message: z.string().trim().min(1, "Write a message first.").max(30_000, "This message is too long (30,000 characters at most).") });

/** Streams the answer as one JSON object per line: {text}, then {done} or {error}. */
export async function POST(request: Request) {
  const g = await guard(request);
  if ("response" in g) return g.response;
  if (!mentorEnabled()) return problem("The AI mentor is not connected. Add ANTHROPIC_API_KEY on the server.", 503);
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) return problem(input.error.issues[0]!.message);
  const { message, projectId } = input.data;
  const userId = g.user.id;
  const db = await getDb();

  let threadId = input.data.threadId;
  const isNew = !threadId;
  if (threadId) {
    const [own] = await db.select({ id: mentorThreads.id }).from(mentorThreads).where(and(eq(mentorThreads.id, threadId), eq(mentorThreads.userId, userId)));
    if (!own) return problem("This conversation no longer exists.", 404);
  } else {
    const [row] = await db.insert(mentorThreads).values({ userId, title: message.replace(/\s+/g, " ").slice(0, 80) }).returning({ id: mentorThreads.id });
    threadId = row!.id;
  }
  const thread = threadId;
  const [question] = await db.insert(mentorMessages).values({ userId, threadId: thread, role: "user", content: message }).returning({ id: mentorMessages.id });

  const rows = await db.select().from(mentorMessages).where(eq(mentorMessages.threadId, thread)).orderBy(asc(mentorMessages.createdAt));
  const recent = rows.slice(-HISTORY);
  while (recent[0]?.role === "assistant") recent.shift();
  const system = await mentorSystem(userId, projectId);
  const model = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;
  const upstream = new Anthropic().beta.messages.stream(
    {
      model,
      max_tokens: 32_000,
      system,
      messages: recent.map((m) => ({ role: m.role, content: m.content })),
      // If the model's safety filter declines a request, another suitable model answers instead.
      ...(model === DEFAULT_MODEL && { output_config: { effort: "medium" as const }, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }),
    },
    { signal: request.signal },
  );

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: object) => { try { controller.enqueue(encoder.encode(`${JSON.stringify(data)}\n`)); } catch { /* the reader has gone */ } };
      let answer = "";
      let failure: string | null = null;
      try {
        for await (const event of upstream) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            answer += event.delta.text;
            send({ text: event.delta.text });
          }
        }
        const final = await upstream.finalMessage();
        if (final.stop_reason === "refusal") failure = "The mentor declined to answer this. Rephrase the question or ask something else.";
        else if (final.stop_reason === "max_tokens") failure = "The answer reached its length limit and stops here. Ask the mentor to continue.";
      } catch (error) {
        failure = explain(error);
        if (!(error instanceof Anthropic.APIUserAbortError)) console.error("Mentor:", error);
      }
      try {
        if (answer.trim()) {
          await db.insert(mentorMessages).values({ userId, threadId: thread, role: "assistant", content: answer });
          await db.update(mentorThreads).set({ updatedAt: new Date() }).where(eq(mentorThreads.id, thread));
        } else if (isNew) {
          await db.delete(mentorThreads).where(eq(mentorThreads.id, thread));
        } else {
          await db.delete(mentorMessages).where(eq(mentorMessages.id, question!.id));
        }
      } catch (error) {
        console.error("Mentor, saving:", error);
        failure ??= "The answer could not be saved. Copy it if you need it.";
      }
      if (failure) send({ error: failure, threadId: answer.trim() || !isNew ? thread : null });
      else send({ done: true, threadId: thread });
      try { controller.close(); } catch { /* already closed */ }
    },
    cancel() { upstream.abort(); },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
}

function explain(error: unknown) {
  if (error instanceof Anthropic.APIUserAbortError) return "Stopped.";
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) return "The AI provider refused the API key. Check ANTHROPIC_API_KEY on the server.";
  if (error instanceof Anthropic.NotFoundError) return "The AI model was not found. Check ANTHROPIC_MODEL on the server.";
  if (error instanceof Anthropic.RateLimitError) return "The AI provider's usage limit is reached. Try again in a minute.";
  if (error instanceof Anthropic.APIConnectionError) return "The AI provider could not be reached. Try again.";
  if (error instanceof Anthropic.APIError && error.status === 400) return "The AI provider rejected the request. Check the account's credit and the model name.";
  return "The mentor could not answer. Try again.";
}
