import { z } from "zod";
import { stop, view } from "@/server/agent/loop";
import { guard, problem } from "@/server/route";

type Props = { params: Promise<{ id: string }> };
export async function GET(request: Request, { params }: Props) {
  const g = await guard(request);
  if ("response" in g) return g.response;
  const { id } = await params;
  const found = z.uuid().safeParse(id).success ? await view(id, g.user.id) : null;
  return found ? Response.json(found, { headers: { "Cache-Control": "no-store" } }) : problem("This conversation no longer exists.", 404);
}
/** Stops the agent after the action it is carrying out. */
export async function DELETE(request: Request, { params }: Props) {
  const g = await guard(request);
  if ("response" in g) return g.response;
  const { id } = await params;
  if (z.uuid().safeParse(id).success) await stop(id, g.user.id);
  return Response.json({ ok: true });
}
