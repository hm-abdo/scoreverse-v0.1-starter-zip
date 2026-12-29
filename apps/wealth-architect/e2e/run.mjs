// Browser test of the built app. It uses a throwaway database and local stand-ins for the AI provider and CoinGecko.
// Run "npm run build" first. Set E2E_DATABASE_URL to an EMPTY PostgreSQL database to test against a real server.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";

const { chromium } = createRequire(import.meta.url)("playwright");
const root = path.resolve(import.meta.dirname, "..");
const work = mkdtempSync(path.join(tmpdir(), "wa-e2e-"));
const shots = process.env.E2E_SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const port = Number(process.env.E2E_PORT || 3210);
const base = `http://localhost:${port}`;
const databaseUrl = process.env.E2E_DATABASE_URL ?? "";

// ---- Stand-ins for outside services
const aiRequests = [];
const DAY = 86_400_000;
const stub = createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    if (req.url.includes("/market_chart")) {
      const midnight = Math.floor(Date.now() / DAY) * DAY;
      const prices = Array.from({ length: 365 }, (_, i) => [midnight - (364 - i) * DAY, 1000 + 200 * Math.sin(i / 25) + i]);
      res.setHeader("content-type", "application/json");
      return res.end(JSON.stringify({ prices: [...prices, [Date.now(), 99999]] }));
    }
    const input = JSON.parse(body);
    aiRequests.push({ headers: req.headers, input });
    if (JSON.stringify(input.messages.at(-1)).includes("FAIL")) { res.statusCode = 401; res.setHeader("content-type", "application/json"); return res.end('{"type":"error","error":{"type":"authentication_error","message":"bad key"}}'); }
    res.setHeader("content-type", "text/event-stream");
    const send = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
    send("message_start", { message: { id: "msg_1", type: "message", role: "assistant", model: input.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } });
    send("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
    for (const text of ["Start with **one customer**.", "\n\n- Ask them ", "about the problem"]) send("content_block_delta", { index: 0, delta: { type: "text_delta", text } });
    send("content_block_stop", { index: 0 });
    send("message_delta", { delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 9 } });
    send("message_stop", {});
    res.end();
  });
});
await new Promise((r) => stub.listen(0, "127.0.0.1", r));
const stubUrl = `http://127.0.0.1:${stub.address().port}`;

// ---- The app
if (databaseUrl) { const r = spawnSync(process.execPath, ["scripts/migrate.mjs"], { cwd: root, env: { ...process.env, DATABASE_URL: databaseUrl }, stdio: "inherit" }); if (r.status) process.exit(1); }
const env = { ...process.env, DATABASE_URL: databaseUrl, PGLITE_DIR: path.join(work, "pg"), INSECURE_COOKIES: "true", ALLOW_SIGNUPS: "", APP_TIMEZONE: "Africa/Casablanca", ANTHROPIC_API_KEY: "test-key", ANTHROPIC_AUTH_TOKEN: "", ANTHROPIC_MODEL: "", ANTHROPIC_BASE_URL: stubUrl, COINGECKO_BASE_URL: stubUrl, COINGECKO_API_KEY: "", NO_PROXY: "localhost,127.0.0.1", NEXT_TELEMETRY_DISABLED: "1" };
let log = "";
const startApp = async (extra = {}) => {
  const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(port)], { cwd: root, env: { ...env, ...extra } });
  for (const s of [child.stdout, child.stderr]) s.on("data", (d) => (log += d));
  for (let i = 0; i < 100; i++) { try { await fetch(`${base}/login`); return child; } catch { await new Promise((r) => setTimeout(r, 200)); } }
  throw new Error(`The app did not start.\n${log}`);
};
const stopApp = (child) => new Promise((r) => { child.on("exit", r); child.kill(); setTimeout(() => child.kill("SIGKILL"), 5000).unref(); });
let app = await startApp();

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1360, height: 900 } });
const page = await context.newPage();
page.setDefaultTimeout(8000);
const problems = [];
const watch = (p) => {
  p.on("pageerror", (e) => problems.push(`${p.url()}: ${e.message}`));
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) problems.push(`${p.url()}: ${m.text()}`); });
  p.on("response", (r) => { if (r.status() >= 500 && !r.url().includes("expected")) problems.push(`${r.status()} ${r.url()}`); });
};
watch(page);

let failed = 0, passed = 0;
async function test(name, run) {
  try { await run(); passed++; console.log(`ok    ${name}`); }
  catch (e) { failed++; console.log(`FAIL  ${name}\n      ${page.url()}\n      ${String(e.message).split("\n").slice(0, 12).join("\n      ")}`); if (shots) await page.screenshot({ path: path.join(shots, `fail-${failed}.png`) }).catch(() => {}); await page.goto(`${base}/`).catch(() => {}); }
}
/** Opens a page and waits until React has taken over, so that clicks and typing count. */
async function open(p, url) {
  const response = await p.goto(base + url);
  await p.waitForFunction(() => { const e = [...document.querySelectorAll("form, button")]; return e.length > 0 && e.every((x) => Object.keys(x).some((k) => k.startsWith("__reactProps"))); });
  return response;
}
const go = (url) => open(page, url);
const sees = (text, scope = page.locator("main")) => scope.getByText(text).first().waitFor();
async function fill(scope, fields) {
  for (const [label, value] of Object.entries(fields)) {
    const exact = scope.getByLabel(label, { exact: true });
    const field = (await exact.count()) ? exact.first() : scope.getByLabel(label).first();
    if (await field.evaluate((e) => e.tagName === "SELECT")) await field.selectOption(typeof value === "string" ? { label: value } : value);
    else await field.fill(String(value));
  }
}
const dialog = page.getByRole("dialog");
/** Opens a dialog, fills it in and saves it. With `error`, expects a refusal with that text. */
async function save(button, fields, { error, scope = page, nth = 0 } = {}) {
  await scope.getByRole("button", { name: button, exact: typeof button === "string" }).nth(nth).click();
  await fill(dialog, fields);
  await dialog.locator("button.btn-main").click();
  if (error) { await sees(error, dialog); await dialog.getByRole("button", { name: "Cancel" }).click(); }
  await dialog.waitFor({ state: "detached" });
}
const isoDay = (offset) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
const newId = (href) => href.split("/").pop();

// ---- Account
await test("pages need an account", async () => {
  for (const url of ["/", "/finance", "/settings", "/invest/bvc", "/learn"]) { await go(url); assert.match(page.url(), /\/(login|signup)$/, url); }
  for (const url of ["/api/backup", "/api/export?what=trades", "/api/files/00000000-0000-4000-8000-000000000000"]) assert.equal((await fetch(base + url)).status, 401, url);
});
await test("sign up", async () => {
  await go("/signup");
  await fill(page, { Name: "Test Learner", Email: "learner@example.com", Password: "a long password" });
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(`${base}/`);
  const cookie = (await context.cookies()).find((c) => c.name === "wa_session");
  assert.ok(cookie.httpOnly && cookie.sameSite === "Lax");
});
await test("sign-up closes after the first account", async () => {
  const other = await browser.newContext(); const p = await other.newPage();
  await p.goto(`${base}/signup`); assert.match(p.url(), /login/);
  await p.getByLabel("Email").fill("learner@example.com"); await p.getByLabel("Password").fill("wrong password");
  await p.getByRole("button", { name: "Sign in" }).click(); await p.getByText(/not correct|incorrect|wrong/i).first().waitFor();
  await other.close();
});

// ---- Learning
await test("complete a lesson", async () => {
  await go("/learn/ai");
  const first = page.locator('a[href^="/learn/lesson/"]').first();
  await first.click(); await page.waitForURL(/lesson/);
  await fill(page, { "Your answer": "I listed three tasks for a real estate agency.", "Minutes spent": 40 });
  await page.getByRole("button", { name: "Complete lesson" }).click();
  await sees(/^Completed /);
  await page.reload(); assert.equal(await page.getByLabel("Your answer").inputValue(), "I listed three tasks for a real estate agency.");
});
await test("log study time", async () => { await go("/learn"); await save("Log study time", { Minutes: 90, "What did you work on": "Reading" }); });

// The curriculum is read from the source, so the test answers every quiz correctly.
const { PILLARS } = await import(path.join(root, "e2e/content.mjs")).then((m) => m.load(root));
async function takeQuiz(m, right) {
  await go(`/learn/quiz/${m.id}`);
  const retry = page.getByRole("link", { name: "Try again" });
  if (await retry.count()) { await retry.click(); await page.getByRole("button", { name: "Check answers" }).waitFor(); }
  for (const [i, q] of m.quiz.entries()) await page.locator(`input[name="q${i}"][value="${right ? q.answer : (q.answer + 1) % q.options.length}"]`).check();
  await page.getByRole("button", { name: "Check answers" }).click();
  await sees(right ? /^Passed: / : /^Not passed yet: 0 of/);
}
const crypto = PILLARS.find((p) => p.id === "crypto");
await test("fail a quiz, retry and pass", async () => { const m = PILLARS[0].modules[0]; await takeQuiz(m, false); await takeQuiz(m, true); });
await test("earn a certificate for a whole pillar", async () => {
  assert.equal((await page.goto(`${base}/learn/certificate/crypto`)).status(), 404);
  for (const l of crypto.modules.flatMap((m) => m.lessons)) { await go(`/learn/lesson/${l.id}`); await fill(page, { "Your answer": "I did the exercise and noted it." }); await page.getByRole("button", { name: "Complete lesson" }).click(); await sees(/^Completed /); }
  for (const m of crypto.modules) await takeQuiz(m, true);
  await go("/learn/crypto"); await page.getByRole("button", { name: "Issue certificate" }).click(); await page.getByRole("link", { name: "Open certificate" }).waitFor();
  await go("/learn/certificate/crypto"); await sees("Test Learner"); await sees(/average best score of 100%/);
});

// ---- Projects
let projectId;
const uploaded = Buffer.from([0, 255, 1, 2, 3, 10, 13, 128]);
await test("project with tasks, results and a file", async () => {
  await go("/projects");
  await save("New project", { Title: "Lead follow-up automation", Objective: "Save 5 hours a week for one agency", Deadline: isoDay(20) });
  await page.waitForURL(/projects\/.+/); projectId = newId(page.url());
  await fill(page, { Status: "Completed", "Hours worked": 10, Results: "Saved 6 hours." });
  await page.getByRole("button", { name: "Save project" }).click(); await sees("saved", page.locator("form")).catch(() => sees(/saved/i));
  await page.getByLabel("New task").fill("Call the client"); await page.getByRole("button", { name: "Add", exact: true }).click();
  const box = page.getByRole("checkbox", { name: "Call the client" }); await box.click();
  await page.locator('[role=checkbox][aria-checked=true]').waitFor();
  await page.getByLabel("Upload a file").setInputFiles({ name: "prévision été.bin", mimeType: "application/octet-stream", buffer: uploaded });
  const file = page.getByRole("link", { name: "prévision été.bin" }); await file.waitFor();
  const res = await context.request.get(base + (await file.getAttribute("href")));
  assert.deepEqual(await res.body(), uploaded); assert.match(res.headers()["content-disposition"], /^attachment/);
  await save("Add entry", { Type: "Business income", Amount: 3000, Description: "Invoice 1" });
  await sees(/300 MAD|MAD 300|MAD.300/);
});

// ---- Business
let ventureId;
await test("idea generator and business tools", async () => {
  await go("/business/ideas"); await page.getByRole("button", { name: "Show three ideas" }).click();
  await page.getByRole("button", { name: "Work on this idea" }).first().click();
  await page.waitForURL(/business\/[0-9a-f-]{36}/, { timeout: 5000 }).catch(async () => { await go("/business"); await page.locator('main a[href^="/business/"]:not([href$=ideas])').first().click(); await page.waitForURL(/business\/[0-9a-f-]{36}/); });
  ventureId = page.url().match(/[0-9a-f-]{36}/)[0];
  for (const kind of ["niche", "competitor", "persona", "canvas", "marketing", "projection", "pricing", "funnel"]) {
    await go(`/business/${ventureId}?tool=${kind}`);
    await page.locator("main .btn-main").first().click();
    let n = 0;
    for (const field of await dialog.locator("input:not([type=hidden]), textarea").all()) {
      const type = await field.getAttribute("type");
      if (type === "number") { const max = Number(await field.getAttribute("max")) || Infinity; await field.fill(String(Math.min(max, 40 + 7 * n++))); }
      else await field.fill((await field.getAttribute("name")) === "url" ? "https://example.com/" : `Test ${kind} text`);
    }
    await dialog.locator("button.btn-main").click(); await dialog.waitFor({ state: "detached" });
    await sees(kind === "canvas" ? "Test canvas text" : /./);
    if (shots) await page.screenshot({ path: path.join(shots, `tool-${kind}.png`), fullPage: true });
  }
});

// ---- Finances
await test("enter and import finances", async () => {
  await go("/finance");
  await save("Add entry", { Type: "Business income", Amount: "12000.50", Category: "Client work", Description: "Automation project" });
  await save("Add entry", { Type: "Personal expense", Amount: 4000, Category: "Rent" });
  await save(/target/i, {}).catch(async () => { await dialog.getByRole("button", { name: "Cancel" }).click(); });
  await go("/finance?view=import");
  const csv = `Date;Libellé;Catégorie;Montant\n05/01/2026;Café réunion;Repas;-1 234,56\n2026-02-03;Virement;Ventes;2 500,00\n31/02/2026;Date fausse;X;10,00`;
  const importIt = async () => { await page.getByLabel("CSV file").setInputFiles({ name: "banque.csv", mimeType: "text/csv", buffer: Buffer.from(csv, "latin1") }); await sees("Café réunion"); await sees(/line 4/); await page.getByRole("button", { name: "Import 2 entries" }).click(); };
  await importIt(); await sees(/2 .*(imported|added)/i);
  await go("/finance?view=import"); await importIt(); await sees(/skipped|already|0 /i);
  await go("/finance?view=entries&q=caf%C3%A9"); await sees("1 entry"); await sees(/1,234\.56/);
  const text = await (await context.request.get(`${base}/api/export?what=transactions`)).text();
  assert.equal((text.match(/Café réunion/g) ?? []).length, 1);
});
await test("net worth and goals", async () => {
  await go("/finance?view=balance");
  await save("Add asset", { Name: "Savings account", "Current value": 50000 });
  await save("Add debt", { Name: "Car loan", "Amount still owed": 20000 });
  await save("Add goal", { Goal: "First 100,000", Target: 100000 });
  await sees(/30%/);
});

// ---- Investing (simulated)
const rows = Array.from({ length: 120 }, (_, i) => `${isoDay(i - 120)},${(100 + i * 0.5 + 8 * Math.sin(i / 6)).toFixed(2)}`);
await test("company profile with prices, figures and dividends", async () => {
  await go("/invest/bvc"); await page.getByRole("button", { name: "Add company" }).click();
  await dialog.getByLabel("Choose from a list").selectOption("IAM");
  await dialog.locator("button.btn-main").click(); await dialog.waitFor({ state: "detached" });
  await go("/invest/bvc/IAM");
  await page.getByRole("button", { name: "Import prices (CSV)" }).click();
  await dialog.getByLabel("CSV file").setInputFiles({ name: "iam.csv", mimeType: "text/csv", buffer: Buffer.from(`Date,Close\n${rows.join("\n")}`) });
  await dialog.getByLabel("Source").fill("Test data"); await dialog.getByRole("button", { name: "Import 120 prices" }).click(); await dialog.waitFor({ state: "detached" });
  await save("Add a year", { Year: 2025, Revenue: 1000000, "Net income": 200000, Equity: 1000000, "Financial debt": 500000, "Number of shares": 10000, Source: "Test report, page 1" });
  await save("Add dividend", { "Ex-dividend date": isoDay(-60), "Gross amount": 5, Source: "Test notice" });
  await sees("20%"); assert.match(await page.locator("dl").last().innerText(), /equity\s+0\.5\s/i); await sees("Test report, page 1");
  await page.getByText("Close", { exact: true }).first().waitFor();
  await go("/invest/bvc?view=compare"); await sees("IAM"); await go("/invest/bvc?view=dividends"); await sees("Test notice");
});
await test("simulated trades refuse impossible orders", async () => {
  await go("/invest/bvc?view=portfolio"); await save("New simulated portfolio", { Name: "Zebra fund", "Simulated starting cash": 10000 });
  const trade = (f, o) => save("Record simulated trade", f, o);
  await trade({ Quantity: 50, Price: 100, Fee: 25, Date: isoDay(-100) });
  await trade({ Quantity: 5000, Price: 100, Date: isoDay(-50) }, { error: /cash/i });
  await trade({ Side: "Sell", Quantity: 51, Price: 120, Date: isoDay(-50) }, { error: /hold|own|more than/i });
  await trade({ Side: "Sell", Quantity: 20, Price: 120, Date: isoDay(-50) });
  await trade({ Side: "Sell", Quantity: 10, Price: 120, Date: isoDay(-110) }, { error: /hold|own|more than/i });
  await sees("Value over time"); await sees(/390/);
  assert.equal(await page.locator("table").last().locator("tbody tr").count(), 2);
  await go("/finance?view=balance"); assert.ok(!(await page.locator("main").innerText()).includes("Zebra"));
});
await test("crypto download, strategy test and position size", async () => {
  await go("/invest/crypto"); await page.getByRole("button", { name: "Add BTC" }).click(); await page.getByRole("link", { name: "BTC", exact: true }).click();
  await page.getByRole("button", { name: /Download 1 year/ }).click(); await sees(/CoinGecko, downloaded/);
  assert.ok(!(await page.locator("main").innerText()).includes("99,999"), "the live point must not be stored as a close");
  await go("/invest/crypto?view=tools"); await sees("Buy and hold"); await sees("Largest fall");
  await fill(page, { Capital: 10000, "Entry price": 100, "Stop price": 90 }); await sees("10 units");
  await fill(page, { "Stop price": 110 }); await sees(/must be below/);
});
await test("journal and regulation log", async () => {
  await go("/invest/crypto?view=journal");
  await save("New entry", { Title: "BTC paper buy", "Reasoning and plan": "Trend above average", "Result in R": 1.5, Mistake: "Entered late" });
  await save("New entry", { Title: "Second", "Reasoning and plan": "Test", "Result in R": -1 });
  await sees("+0.25 R"); await sees("50%");
  await go("/invest/crypto?view=rules"); await save("Record a check", { "What you found": "Draft still listed", Link: "https://example.com/law" }); await sees("Draft still listed");
});

// ---- Mentor
await test("AI mentor streams, saves and keeps financial data private", async () => {
  await go("/mentor"); await page.getByLabel("Message to the mentor").fill("How do I find a customer?"); await page.getByRole("button", { name: "Send" }).click();
  await page.locator("main strong", { hasText: "one customer" }).waitFor(); await page.waitForURL(/thread=/);
  const { input, headers } = aiRequests.at(-1);
  assert.equal(headers["x-api-key"] ?? headers.authorization, headers["x-api-key"] ? "test-key" : "Bearer test-key"); assert.equal(input.fallbacks, "default");
  const sent = JSON.stringify(input);
  for (const secret of ["12000.5", "Savings account", "Car loan", "learner@example.com", "Zebra"]) assert.ok(!sent.includes(secret), `${secret} was sent to the AI provider`);
  await go(page.url().slice(base.length)); await sees("How do I find a customer?");
  await page.getByLabel("Message to the mentor").fill("FAIL please"); await page.getByRole("button", { name: "Send" }).click(); await sees(/refused the API key/);
  assert.equal(await page.getByLabel("Message to the mentor").inputValue(), "FAIL please");
});

// ---- Settings, search, backup
await test("learning plan must add up to 100%", async () => {
  await go("/settings"); await sees("Learning plan");
  const share = page.locator('main input[type="number"][max="100"], main input[type="range"]').first(); const before = await share.inputValue();
  await share.fill(String(Number(before) - 5)); assert.ok(await page.getByText(/95/).count());
  await fill(page, { "Monthly spending you want to cover": 10000 }); await page.getByRole("button", { name: "Save financial settings" }).click(); await sees(/saved/i);
  await go("/performance"); await sees(/3,000,000|3 000 000|3,428,571|2,500,000/);
});
await test("search finds lessons and records", async () => { await go("/search?q=invoice"); await sees("Invoice 1"); await go("/search?q=wallet"); assert.ok(await page.locator('main a[href^="/learn/lesson/"]').count()); });

const count = async () => { const b = await (await context.request.get(`${base}/api/backup`)).json(); return { b, n: Object.fromEntries(Object.entries(b.tables).map(([k, v]) => [k, v.length])) }; };
await test("backup, damage check and restore", async () => {
  const before = await count(); const raw = JSON.stringify(before.b);
  assert.ok(before.n.trades === 2 && before.n.projectFiles === 1 && before.n.mentorMessages === 2, JSON.stringify(before.n));
  assert.ok(!raw.includes("passwordHash") && !raw.includes("tokenHash"));
  const damaged = structuredClone(before.b); damaged.tables.trades[0].assetId = "missing";
  const restore = async (data) => { await go("/settings"); await page.getByLabel("Restore from a backup file").setInputFiles({ name: "b.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(data)) }); await page.getByLabel(/Replace all my current records/).check(); await page.getByRole("button", { name: "Restore backup" }).click(); };
  await restore(damaged); await sees(/damaged/); assert.deepEqual((await count()).n, before.n);
  await go("/projects"); await page.getByRole("link", { name: /Lead follow-up/ }).first().click(); await page.waitForURL(/projects\/.+/); await save(/Delete project/, {}); 
  await restore(before.b); await sees(/restored/i); assert.deepEqual((await count()).n, before.n);
  await go("/projects"); await page.getByRole("link", { name: /Lead follow-up/ }).first().click(); const file = page.getByRole("link", { name: "prévision été.bin" }); await file.waitFor();
  assert.deepEqual(await (await context.request.get(base + (await file.getAttribute("href")))).body(), uploaded);
  projectId = newId(page.url()); await go("/business"); ventureId = (await page.locator('main a[href^="/business/"]:not([href$=ideas])').first().getAttribute("href")).split("/").pop();
});
await test("requests from other sites are refused", async () => {
  for (const url of ["/api/backup", "/api/mentor", "/api/files"]) for (const headers of [{ origin: "https://evil.example" }, {}]) assert.equal((await context.request.post(base + url, { headers, data: "{}" })).status(), 403, url);
});

// ---- Layout on every page
const pages = ["/", "/roadmap", "/learn", "/learn/bvc", "/learn/lesson/crypto-morocco", `/learn/quiz/${PILLARS[0].modules[0].id}`, "/learn/certificate/crypto", "/mentor", "/projects", `/projects/${projectId}`, "/business", "/business/ideas", `/business/${ventureId}`, `/business/${ventureId}?tool=canvas`, `/business/${ventureId}?tool=projection`, "/invest", "/invest/bvc", "/invest/bvc?view=portfolio", "/invest/bvc?view=compare", "/invest/bvc/IAM", "/invest/crypto", "/invest/crypto?view=journal", "/invest/crypto?view=tools", "/invest/crypto?view=rules", "/finance", "/finance?view=entries", "/finance?view=balance", "/finance?view=import", "/performance", "/settings", "/search?q=price"];
await test("no page scrolls sideways on desktop, tablet or phone", async () => {
  const wide = [];
  await Promise.all([["desktop", 1360, 900], ["tablet", 820, 1180], ["phone", 375, 812]].map(async ([name, width, height]) => {
    const p = await context.newPage(); watch(p); await p.setViewportSize({ width, height });
    for (const url of pages) {
      const r = await open(p, url); assert.equal(r.status(), 200, url);
      const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (over > 0) wide.push(`${name} ${url} (+${over}px)`);
      if (shots) await p.screenshot({ path: path.join(shots, `${name}-${url.replace(/[0-9a-f-]{36}/, "id").replace(/\W+/g, "_")}.png`), fullPage: true });
    }
    await p.close();
  }));
  assert.deepEqual(wide, []);
});

// ---- Records survive a restart; a second person sees nothing; the app works without an AI key
await test("data survives a restart and the app works without an AI key", async () => {
  await stopApp(app); app = await startApp({ ALLOW_SIGNUPS: "true", ANTHROPIC_API_KEY: "" });
  await go("/projects"); await sees("Lead follow-up automation"); await go("/mentor"); await sees(/ANTHROPIC_API_KEY|not connected/i);
});
await test("a second account cannot reach the first one's records", async () => {
  const mine = (await count()).b.tables; const other = await browser.newContext(); const p = await other.newPage(); watch(p);
  await p.goto(`${base}/signup`); await p.getByLabel("Name").fill("Other"); await p.getByLabel("Email").fill("other@example.com"); await p.getByLabel("Password").fill("another password"); await p.getByRole("button", { name: "Create account" }).click(); await p.waitForURL(`${base}/`);
  for (const url of [`/projects/${projectId}`, `/business/${ventureId}`, "/invest/bvc/IAM", `/api/files/${mine.projectFiles[0].id}`]) assert.equal((await other.request.get(base + url)).status(), 404, url);
  const theirs = (await (await other.request.get(`${base}/api/backup`)).json()).tables; assert.equal(theirs.transactions.length + theirs.assets.length + theirs.projects.length, 0);
  assert.equal((await other.request.post(`${base}/api/files`, { headers: { origin: base }, multipart: { projectId, file: { name: "x.txt", mimeType: "text/plain", buffer: Buffer.from("x") } } })).status(), 404);
  await other.close();
});
await test("change password and sign out", async () => {
  await go("/settings"); await fill(page, { "Current password": "a long password", "New password": "a newer password" }); await page.getByRole("button", { name: "Change password" }).click(); await sees(/changed/i);
  await page.getByRole("button", { name: "Sign out" }).first().click(); await page.waitForURL(/login/); await go("/finance"); assert.match(page.url(), /login/);
  await fill(page, { Email: "learner@example.com", Password: "a newer password" }); await page.getByRole("button", { name: "Sign in" }).click(); await page.waitForURL(`${base}/`);
});
await test("a forgotten password can be reset on the server", async () => {
  await stopApp(app);
  const run = (email, password) => spawnSync(process.execPath, ["scripts/reset-password.mjs", email], { cwd: root, env, input: `${password}\n`, encoding: "utf8" });
  assert.equal(run("nobody@example.com", "third password").status, 1); assert.equal(run("learner@example.com", "short").status, 1);
  const r = run("Learner@example.com", "third password"); assert.equal(r.status, 0, r.stdout + r.stderr);
  app = await startApp(); await go("/finance"); assert.match(page.url(), /login/);
  await fill(page, { Email: "learner@example.com", Password: "third password" }); await page.getByRole("button", { name: "Sign in" }).click(); await page.waitForURL(`${base}/`);
});
await test("no errors in the browser console", () => assert.deepEqual([...new Set(problems)], []));

await browser.close(); await stopApp(app); stub.close(); rmSync(work, { recursive: true, force: true });
if (failed && log) writeFileSync(path.join(shots || tmpdir(), "wa-e2e-app.log"), log);
const unexpected = log.split("\n").filter((l) => /⨯|Unhandled|TypeError/.test(l));
if (unexpected.length) console.log(`Server log:\n${unexpected.slice(0, 10).join("\n")}`);
console.log(`\n${passed} passed, ${failed} failed${databaseUrl ? " (PostgreSQL)" : " (embedded database)"}`);
process.exit(failed ? 1 : 0);
