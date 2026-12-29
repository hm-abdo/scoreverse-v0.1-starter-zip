import "server-only";
import { and, eq } from "drizzle-orm";
import type { AnyPgColumn, AnyPgTable } from "drizzle-orm/pg-core";
import { getDb } from "@/db";
import { UserError } from "./action";

/** Stops a form from linking to a record that belongs to someone else. */
export async function assertOwned(table: AnyPgTable & { id: AnyPgColumn; userId: AnyPgColumn }, id: string | null, userId: string, label: string) {
  if (!id) return;
  const rows = await (await getDb()).select({ id: table.id }).from(table as AnyPgTable).where(and(eq(table.id, id), eq(table.userId, userId)));
  if (!rows.length) throw new UserError(`This ${label} no longer exists.`);
}
