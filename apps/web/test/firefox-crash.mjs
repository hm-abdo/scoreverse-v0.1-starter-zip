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
const variants = {
  "nothing": { act },
  "no worker": { before: noWorker, act },
  "never terminated": { before: noTerminate, act },
  "stop on beforeunload": { before: stopOn("beforeunload"), act },
  "stop on pagehide": { before: stopOn("pagehide"), act },
  "no preview saved": { before: page => page.addInitScript(() => { HTMLCanvasElement.prototype.toBlob = function (done) { setTimeout(() => done(null), 1e6); }; }), act },
  "png preview": { before: page => page.addInitScript(() => { const o = HTMLCanvasElement.prototype.toBlob; HTMLCanvasElement.prototype.toBlob = function (done) { return o.call(this, done); }; }), act },
};
const browser = await firefox.launch();
for (const [name, { before, act }] of Object.entries(variants)) {
  const found = {};
  for (let i = 0; i < 12; i++) {
    const context = await browser.newContext(), page = await context.newPage();
    page.setDefaultTimeout(4000);
    let result = "fine";
    try {
      await before?.(page);
      await page.goto(app);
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
