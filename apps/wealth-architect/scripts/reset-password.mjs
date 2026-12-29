// Sets a new password for an account and signs it out everywhere: npm run password:reset -- you@example.com
// With the embedded database, stop the app first.
import { randomBytes, scryptSync } from "node:crypto";
import { existsSync } from "node:fs";
import { createInterface } from "node:readline/promises";

for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);
const email = process.argv[2]?.trim().toLowerCase();
if (!email) { console.error("Usage: npm run password:reset -- you@example.com"); process.exit(1); }

const input = createInterface({ input: process.stdin, output: process.stdout });
const password = await input.question("New password (at least 10 characters, shown while you type): ");
input.close();
if (password.length < 10) { console.error("Use at least 10 characters. Nothing was changed."); process.exit(1); }

// Same parameters as hashPassword() in src/server/auth.ts.
const salt = randomBytes(16);
const hash = `${salt.toString("base64")}:${scryptSync(password, salt, 64, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }).toString("base64")}`;

let query, close;
if (process.env.DATABASE_URL) {
  const sql = (await import("postgres")).default(process.env.DATABASE_URL, { max: 1, prepare: false });
  query = (text, values) => sql.unsafe(text, values); close = () => sql.end();
} else {
  const dir = process.env.PGLITE_DIR || ".data/pg";
  if (!existsSync(dir)) { console.error(`No database found in ${dir}.`); process.exit(1); }
  const db = new (await import("@electric-sql/pglite")).PGlite(dir);
  query = async (text, values) => (await db.query(text, values)).rows; close = () => db.close();
}
const [user] = await query("update users set password_hash = $1 where email = $2 returning id", [hash, email]);
if (user) { await query("delete from sessions where user_id = $1", [user.id]); await query("delete from login_attempts where email = $1", [email]).catch(() => {}); }
await close();
console.log(user ? "Password changed. Sign in with the new one." : "No account has this email address. Nothing was changed.");
process.exit(user ? 0 : 1);
