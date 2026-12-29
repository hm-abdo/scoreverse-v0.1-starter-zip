import { createHash, timingSafeEqual } from "node:crypto";
import { tick } from "@/server/automation/engine";

export const maxDuration = 300;
const hash = (s: string) => createHash("sha256").update(s).digest();

/** For hosting without a permanent server: a cron service calls this with "Authorization: Bearer CRON_SECRET". */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !timingSafeEqual(hash(request.headers.get("authorization") ?? ""), hash(`Bearer ${secret}`))) return Response.json({ error: "Not allowed." }, { status: 401 });
  return Response.json({ started: await tick() }, { headers: { "Cache-Control": "no-store" } });
}
