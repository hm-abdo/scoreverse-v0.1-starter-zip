import "server-only";
import { mkdirSync } from "node:fs";
import path from "node:path";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

async function connect(): Promise<Database> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const [{ drizzle }, { default: postgres }] = await Promise.all([import("drizzle-orm/postgres-js"), import("postgres")]);
    // prepare: false keeps this compatible with Supabase's transaction pooler.
    return drizzle(postgres(url, { prepare: false, max: 5 }), { schema }) as unknown as Database;
  }
  if (process.env.VERCEL) throw new Error("Set DATABASE_URL: the embedded database cannot be used on serverless hosting.");
  const [{ drizzle }, { migrate }, { PGlite }] = await Promise.all([
    import("drizzle-orm/pglite"),
    import("drizzle-orm/pglite/migrator"),
    import("@electric-sql/pglite"),
  ]);
  const dir = path.resolve(/* turbopackIgnore: true */ process.cwd(), process.env.PGLITE_DIR || ".data/pg");
  mkdirSync(dir, { recursive: true });
  const db = drizzle(new PGlite(dir), { schema });
  await migrate(db, { migrationsFolder: path.resolve(/* turbopackIgnore: true */ process.cwd(), "drizzle") });
  return db as unknown as Database;
}

// Kept on globalThis so hot reloading in development does not open the database twice.
const store = globalThis as unknown as { __waDb?: Promise<Database> };

export function getDb(): Promise<Database> {
  store.__waDb ??= connect().catch((error) => {
    store.__waDb = undefined;
    throw error;
  });
  return store.__waDb;
}
