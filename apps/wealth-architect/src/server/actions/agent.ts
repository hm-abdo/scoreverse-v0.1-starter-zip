"use server";
import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db";
import { agentThreads } from "@/db/schema";
import { action, f } from "../action";

export const deleteAgentThread = action(z.object({ id: f.id }), async ({ id }, user) => {
  await (await getDb()).delete(agentThreads).where(and(eq(agentThreads.id, id), eq(agentThreads.userId, user.id)));
  redirect("/agent");
});
