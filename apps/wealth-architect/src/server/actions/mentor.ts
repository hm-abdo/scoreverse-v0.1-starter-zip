"use server";
import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db";
import { mentorThreads } from "@/db/schema";
import { action, f } from "../action";

export const deleteThread = action(z.object({ id: f.id }), async ({ id }, user) => {
  await (await getDb()).delete(mentorThreads).where(and(eq(mentorThreads.id, id), eq(mentorThreads.userId, user.id)));
  redirect("/mentor");
});
