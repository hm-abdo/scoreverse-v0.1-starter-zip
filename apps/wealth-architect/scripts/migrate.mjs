// Applies the SQL files in ./drizzle to the database in DATABASE_URL.
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { existsSync } from "node:fs";

for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);
const url = process.env.DATABASE_URL;
if (!url) {
  console.log("DATABASE_URL is empty: the embedded database migrates itself when the app starts.");
  process.exit(0);
}
const client = postgres(url, { max: 1, prepare: false });
await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
await client.end();
console.log("Database is up to date.");
