import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { projectFiles, projects } from "@/db/schema";
import { MAX_FILE_BYTES } from "@/lib/limits";
import { UserError } from "@/server/action";
import { assertOwned } from "@/server/owned";
import { guard, problem } from "@/server/route";

export async function POST(request: Request) {
  const g = await guard(request);
  if ("response" in g) return g.response;
  if (Number(request.headers.get("content-length")) > MAX_FILE_BYTES + 100_000) return problem("Files can be up to 10 MB.", 413);
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const projectId = form?.get("projectId");
  if (!(file instanceof File) || typeof projectId !== "string" || !/^[0-9a-f-]{36}$/i.test(projectId)) return problem("Choose a file to upload.");
  if (file.size === 0) return problem("This file is empty.");
  if (file.size > MAX_FILE_BYTES) return problem("Files can be up to 10 MB.", 413);
  try {
    await assertOwned(projects, projectId, g.user.id, "project");
  } catch (error) {
    if (error instanceof UserError) return problem(error.message, 404);
    throw error;
  }
  await (await getDb()).insert(projectFiles).values({ userId: g.user.id, projectId, name: file.name.slice(0, 200), mime: file.type || "application/octet-stream", size: file.size, data: Buffer.from(await file.arrayBuffer()) });
  revalidatePath(`/projects/${projectId}`);
  return Response.json({ ok: true });
}
