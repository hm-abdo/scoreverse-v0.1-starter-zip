/** On a normal server, looks for due automations every 15 seconds. Serverless hosting calls /api/automations/tick instead. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build" || process.env.VERCEL || process.env.AUTOMATION_TIMER === "off") return;
  const { tick } = await import("./server/automation/engine");
  const store = globalThis as unknown as { __waTimer?: NodeJS.Timeout };
  clearInterval(store.__waTimer);
  let busy = false;
  store.__waTimer = setInterval(async () => {
    if (busy) return;
    busy = true;
    try { await tick(); } catch (e) { console.error("Automations:", e); } finally { busy = false; }
  }, 15_000);
  store.__waTimer.unref();
}
