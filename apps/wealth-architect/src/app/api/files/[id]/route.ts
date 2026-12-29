import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { projectFiles } from "@/db/schema";
import { guard, problem } from "@/server/route";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await guard(request);
  if ("response" in g) return g.response;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return problem("File not found.", 404);
  const [file] = await (await getDb()).select().from(projectFiles).where(and(eq(projectFiles.id, id), eq(projectFiles.userId, g.user.id)));
  if (!file) return problem("File not found.", 404);
  // Always a download, never rendered: an uploaded HTML file must not run on this site.
  return new Response(new Uint8Array(file.data), {
    headers: { "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`, "Cache-Control": "private, no-store" },
  });
}
