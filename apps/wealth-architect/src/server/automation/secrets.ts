import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { UserError } from "../action";

function key() {
  let secret = process.env.ENCRYPTION_KEY;
  if (!secret && !process.env.DATABASE_URL) {
    // The embedded database lives on this disk, so its key can be kept beside it.
    const file = `${path.resolve(/* turbopackIgnore: true */ process.cwd(), process.env.PGLITE_DIR || ".data/pg")}.key`;
    if (!existsSync(file)) { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, randomBytes(32).toString("hex"), { mode: 0o600, flag: "wx" }); }
    secret = readFileSync(file, "utf8");
  }
  if (!secret || secret.length < 32) throw new UserError("Set ENCRYPTION_KEY on the server (32 characters or more) before saving keys.");
  return createHash("sha256").update(secret).digest();
}
export function encrypt(text: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]).toString("base64");
}
export function decrypt(stored: string) {
  const k = key();
  try {
    const b = Buffer.from(stored, "base64");
    const d = createDecipheriv("aes-256-gcm", k, b.subarray(0, 12), { authTagLength: 16 });
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
  } catch { throw new UserError("A saved key can no longer be read, because ENCRYPTION_KEY has changed. Save the key again."); }
}
