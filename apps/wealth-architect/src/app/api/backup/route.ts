import { revalidatePath } from "next/cache";
import { today } from "@/lib/dates";
import { UserError } from "@/server/action";
import { createBackup, restoreBackup } from "@/server/backup";
import { guard, problem } from "@/server/route";

export async function GET(request: Request) {
  const g = await guard(request);
  if ("response" in g) return g.response;
  return new Response(JSON.stringify(await createBackup(g.user.id)), {
    headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="wealth-architect-backup-${today()}.json"`, "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  const g = await guard(request);
  if ("response" in g) return g.response;
  const backup = await request.json().catch(() => null);
  try {
    const total = await restoreBackup(g.user.id, backup);
    revalidatePath("/", "layout");
    return Response.json({ message: `Backup restored: ${total} records.` });
  } catch (error) {
    if (error instanceof UserError) return problem(error.message);
    throw error;
  }
}
