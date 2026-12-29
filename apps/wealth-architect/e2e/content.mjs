// Loads the TypeScript curriculum for the browser test.
import { mkdtempSync, rmSync } from "node:fs";
import path from "node:path";
import { createServer } from "vite";

export async function load(root) {
  const cacheDir = mkdtempSync(path.join(root, "node_modules/.e2e-"));
  const vite = await createServer({ root, configFile: false, cacheDir, logLevel: "error", server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true }, resolve: { alias: { "@": path.join(root, "src") } }, appType: "custom" });
  try { return await vite.ssrLoadModule("/src/content/index.ts"); }
  finally { await vite.close(); rmSync(cacheDir, { recursive: true, force: true }); }
}
