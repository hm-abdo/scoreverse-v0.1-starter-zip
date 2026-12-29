import { eq } from "drizzle-orm";
import { after } from "next/server";
import { getDb } from "@/db";
import { automations } from "@/db/schema";
import { graphSchema, triggerOf } from "@/lib/automation";
import { UserError } from "@/server/action";
import { enqueue, execute } from "@/server/automation/engine";

export const maxDuration = 300;
const LIMIT = 256_000;
// Forms on other websites may post here. No cookie is read, and the secret address is the permission.
const headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type", "Cache-Control": "no-store" };
const answer = (status: number, message: string) => Response.json(status < 400 ? { ok: true, message } : { ok: false, error: message }, { status, headers });

export const OPTIONS = () => new Response(null, { status: 204, headers });

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const [a] = await (await getDb()).select().from(automations).where(eq(automations.token, (await params).token));
  const graph = graphSchema.safeParse(a?.graph);
  if (!a?.enabled || !graph.success || triggerOf(graph.data)?.type !== "webhook") return answer(404, "Nothing is listening at this address.");
  let body: unknown;
  try { body = await read(request); } catch (e) { return answer(e instanceof RangeError ? 413 : 400, e instanceof RangeError ? "The data is larger than 256 KB." : "Send JSON or form data."); }
  try {
    const id = await enqueue(a.id, "webhook", { body, query: Object.fromEntries(new URL(request.url).searchParams) });
    after(() => execute(id));
    return answer(202, "Received.");
  } catch (e) {
    if (e instanceof UserError) return answer(429, "Too many requests today.");
    throw e;
  }
}

async function read(request: Request): Promise<unknown> {
  const parts: Uint8Array[] = []; let size = 0;
  if (request.body) for await (const part of request.body as unknown as AsyncIterable<Uint8Array>) { size += part.length; if (size > LIMIT) throw new RangeError(); parts.push(part); }
  const data = Buffer.concat(parts);
  const type = request.headers.get("content-type") ?? "";
  if (!data.length) return {};
  if (/multipart\/form-data|x-www-form-urlencoded/i.test(type)) {
    const form = await new Response(data, { headers: { "content-type": type } }).formData();
    return Object.fromEntries([...form].filter((e): e is [string, string] => typeof e[1] === "string"));
  }
  return JSON.parse(data.toString("utf8"));
}
