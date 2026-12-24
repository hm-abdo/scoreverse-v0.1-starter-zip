// Temporary: finds out what makes Firefox crash on reload.
import { firefox } from "playwright";
const app = new URL("../dist/scoreverse.html", import.meta.url).href, backup = new URL("ipad.scoreversebackup", import.meta.url).pathname;
const previews = page => page.waitForFunction(() => [...document.querySelectorAll(".sheet img")].every(i => i.src.startsWith("blob:")));
const remove = async page => {
  await page.getByRole("button", { name: "Options for Old waltz" }).click();
  await page.getByRole("button", { name: "Delete score" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll(".score").length === 2);
};
const noWorker = page => page.addInitScript(() => { window.Worker = class { constructor() { throw new Error("no worker"); } }; });
const noTerminate = page => page.addInitScript(() => { Worker.prototype.terminate = () => {}; });
const stopOn = name => page => page.addInitScript(name => {
  const all = new Set(), Original = Worker;
  window.Worker = class extends Original { constructor(...a) { super(...a); all.add(this); } };
  addEventListener(name, () => { for (const worker of all) worker.terminate(); });
}, name);
const act = async () => {};
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
const server = createServer((_, r) => { r.setHeader("content-type", "text/html"); r.end(readFileSync(new URL(app))); }).listen(8123);
const late = ms => async p => p.waitForTimeout(ms);
const variants = {
  "disk, at once": { act }, "disk, 150 ms": { act: late(150) }, "disk, 400 ms": { act: late(400) },
  "server, at once": { act, url: "http://localhost:8123/" }, "server, 150 ms": { act: late(150), url: "http://localhost:8123/" },
};
const browser = await firefox.launch();
for (const [name, { before, act, url = app }] of Object.entries(variants)) {
  const found = {};
  for (let i = 0; i < 12; i++) {
    const context = await browser.newContext(), page = await context.newPage();
    page.setDefaultTimeout(4000);
    let result = "fine";
    try {
      await before?.(page);
      await page.goto(url);
      await page.setInputFiles("#files", backup);
      await page.locator(".score").first().waitFor();
      await act(page);
      await page.reload();
      await page.locator(".score").first().waitFor();
    } catch (error) { result = error.message.split("\n")[0]; }
    found[result] = (found[result] ?? 0) + 1;
    await context.close().catch(() => {});
  }
  console.log("RESULT", name, JSON.stringify(found));
}
await browser.close();
server.close();
