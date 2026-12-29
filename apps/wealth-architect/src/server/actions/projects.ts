"use server";
import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { PILLAR_IDS } from "@/content";
import { getDb } from "@/db";
import { PROJECT_STATUSES, projectFiles, projects, tasks } from "@/db/schema";
import { monthStart, today } from "@/lib/dates";
import { action, f } from "../action";
import { assertOwned } from "../owned";

const base = { title: f.text("Title"), pillar: z.enum(PILLAR_IDS), objective: f.text("Objective", 2000), deadline: f.optionalDate };

export const createProject = action(z.object(base), async (input, user) => {
  const [row] = await (await getDb()).insert(projects).values({ ...input, userId: user.id }).returning({ id: projects.id });
  redirect(`/projects/${row!.id}`);
});

export const updateProject = action(
  z.object({ id: f.id, ...base, status: z.enum(PROJECT_STATUSES), hours: f.number("Hours", 0, 100_000), notes: f.optionalText("Notes", 50_000), results: f.optionalText("Results", 50_000) }),
  async ({ id, ...input }, user) => {
    const db = await getDb();
    const mine = and(eq(projects.id, id), eq(projects.userId, user.id));
    const [old] = await db.select({ completedOn: projects.completedOn }).from(projects).where(mine);
    await db.update(projects).set({ ...input, completedOn: input.status === "completed" ? (old?.completedOn ?? today()) : null }).where(mine);
    return "Project saved.";
  },
);

export const deleteProject = action(z.object({ id: f.id }), async ({ id }, user) => {
  await (await getDb()).delete(projects).where(and(eq(projects.id, id), eq(projects.userId, user.id)));
  redirect("/projects");
});

export const deleteFile = action(z.object({ id: f.id }), async ({ id }, user) => {
  await (await getDb()).delete(projectFiles).where(and(eq(projectFiles.id, id), eq(projectFiles.userId, user.id)));
  return "File deleted.";
});

export const addTask = action(
  z.object({ title: f.text("Title", 300), due: f.optionalDate, projectId: f.optionalId, objectiveMonth: z.preprocess((v) => v || null, z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Unknown month.").nullable()) }),
  async ({ objectiveMonth, ...input }, user) => {
    await assertOwned(projects, input.projectId, user.id, "project");
    await (await getDb()).insert(tasks).values({ ...input, objectiveMonth: objectiveMonth && monthStart(objectiveMonth), userId: user.id });
    return objectiveMonth ? "Objective added." : "Task added.";
  },
);
export const toggleTask = action(z.object({ id: f.id, done: z.enum(["true", "false"]) }), async ({ id, done }, user) => {
  await (await getDb()).update(tasks).set({ doneOn: done === "true" ? today() : null }).where(and(eq(tasks.id, id), eq(tasks.userId, user.id)));
  return done === "true" ? "Done." : "Reopened.";
});
export const deleteTask = action(z.object({ id: f.id }), async ({ id }, user) => {
  await (await getDb()).delete(tasks).where(and(eq(tasks.id, id), eq(tasks.userId, user.id)));
  return "Deleted.";
});
