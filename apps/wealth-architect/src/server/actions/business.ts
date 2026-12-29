"use server";
import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { DOC_KINDS } from "@/content/business-tools";
import { getDb } from "@/db";
import { VENTURE_STAGES, ventureDocs, ventures } from "@/db/schema";
import { action, f, UserError } from "../action";
import { assertOwned } from "../owned";

const venture = { name: f.text("Name"), summary: f.optionalText("Summary", 5000), model: f.text("Business model"), stage: z.enum(VENTURE_STAGES).default("idea") };

export const createVenture = action(z.object(venture), async (input, user) => {
  const [row] = await (await getDb()).insert(ventures).values({ ...input, userId: user.id }).returning({ id: ventures.id });
  redirect(`/business/${row!.id}`);
});
export const updateVenture = action(z.object({ id: f.id, ...venture }), async ({ id, ...input }, user) => {
  await (await getDb()).update(ventures).set(input).where(and(eq(ventures.id, id), eq(ventures.userId, user.id)));
  return "Business saved.";
});
export const deleteVenture = action(z.object({ id: f.id }), async ({ id }, user) => {
  await (await getDb()).delete(ventures).where(and(eq(ventures.id, id), eq(ventures.userId, user.id)));
  redirect("/business");
});

/** Saves one business document. Each kind declares its fields in content/business-tools.ts. */
export const saveDoc = action(z.object({ id: f.optionalId, ventureId: f.id, kind: z.string(), title: f.text("Title") }).loose(), async (input, user) => {
  const kind = DOC_KINDS.find((k) => k.id === input.kind);
  if (!kind) throw new UserError("Unknown document type.");
  await assertOwned(ventures, input.ventureId, user.id, "business");
  const data: Record<string, string> = {};
  for (const field of kind.fields) {
    const value = String((input as Record<string, unknown>)[field.id] ?? "").trim();
    if (value.length > 10_000) throw new UserError(`${field.label} is too long.`);
    if (field.type === "number" && value !== "" && !(Number(value) >= (field.min ?? 0) && Number(value) <= (field.max ?? 1e12))) throw new UserError(`${field.label} must be a number from ${field.min ?? 0}${field.max ? ` to ${field.max}` : ""}.`);
    data[field.id] = value;
  }
  const db = await getDb();
  const values = { title: input.title, data, updatedAt: new Date() };
  if (input.id) await db.update(ventureDocs).set(values).where(and(eq(ventureDocs.id, input.id), eq(ventureDocs.userId, user.id)));
  else await db.insert(ventureDocs).values({ ...values, kind: kind.id, ventureId: input.ventureId, userId: user.id });
  return `${kind.name} saved.`;
});
export const deleteDoc = action(z.object({ id: f.id }), async ({ id }, user) => {
  await (await getDb()).delete(ventureDocs).where(and(eq(ventureDocs.id, id), eq(ventureDocs.userId, user.id)));
  return "Deleted.";
});
