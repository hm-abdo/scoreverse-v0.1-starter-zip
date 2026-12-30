import { after } from "next/server";
import { z } from "zod";
import { UserError } from "@/server/action";
import { decide, work } from "@/server/agent/loop";
import { guard, problem } from "@/server/route";

export const maxDuration = 300;
const body = z.object({ approve: z.boolean(), note: z.string().trim().max(2000).default("") });

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await guard(request);
  if ("response" in g) return g.response;
  const id = z.uuid().safeParse((await params).id), input = body.safeParse(await request.json().catch(() => null));
  if (!id.success || !input.success) return problem("Request refused.");
  try {
    const thread = await decide(id.data, g.user.id, input.data.approve, input.data.note);
    if (thread) after(() => work(thread));
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof UserError) return problem(e.message, 409);
    throw e;
  }
}
