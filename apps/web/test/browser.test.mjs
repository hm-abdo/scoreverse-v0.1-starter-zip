// Drives the finished file in a browser (BROWSER=firefox or webkit for others), opened from disk as a user would.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test, { after, afterEach, before, beforeEach } from "node:test";
import { fileURLToPath } from "node:url";

const playwright = createRequire(import.meta.url)("playwright");
const at = path => fileURLToPath(new URL(path, import.meta.url));
const app = new URL("../dist/scoreverse.html", import.meta.url).href;
const backup = at("ipad.scoreversebackup");
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });

let browser, context, page, problems;
before(async () => { browser = await playwright[process.env.BROWSER || "chromium"].launch(); });
after(() => browser.close());
beforeEach(async () => {
  context = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true, deviceScaleFactor: shots ? 2 : 1 });
  page = await context.newPage();
  page.setDefaultTimeout(5_000);
  problems = [];
  page.on("pageerror", error => problems.push(String(error)));
  page.on("console", message => { if (["error", "warning"].includes(message.type())) problems.push(message.text()); });
  page.on("request", request => { if (/^(https?|wss?):/.test(request.url())) problems.push(`network: ${request.url()}`); });
  await page.goto(app);
});
afterEach(async () => {
  await context.close();
  assert.deepEqual(problems, []);
});

const shoot = async name => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }); };
const add = files => page.setInputFiles("#files", files);
const button = name => page.getByRole("button", { name, exact: true });
const onPage = number => page.locator(`.pages[data-page="${number}"] canvas`).first().waitFor();
/** Waits until the screen shows what is expected; then reports any difference. */
async function shows(read, expected) {
  let actual;
  for (const end = Date.now() + 5000; Date.now() < end; await page.waitForTimeout(50)) {
    actual = await read();
    if (JSON.stringify(actual) === JSON.stringify(expected)) return;
  }
  assert.deepEqual(actual, expected);
}
const scoreCount = () => page.locator(".score").count();
const titles = () => page.locator(".score strong").allTextContents();
async function openBackup() {
  await add(backup);
  await page.waitForFunction(() => /^(Added|Everything)|: /.test(document.getElementById("message").textContent));
  assert.equal(await page.locator("#message").textContent(), "Added 3 scores, 1 song, 1 setlist, pen notes on 1 page.");
}
/** How much of the drawn page is dark: a blank page means that its picture was not decoded. */
const darkness = () => page.locator(".pages canvas").first().evaluate(canvas => {
  const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
  let dark = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i] < 128) dark++;
  return dark / (data.length / 4);
});

test("a backup opens, stays after a reload and is added only once", async () => {
  await shoot("01-welcome");
  await openBackup();
  await page.waitForFunction(() => [...document.querySelectorAll(".sheet img")].every(i => i.src.startsWith("blob:")));
  await shoot("02-library");
  await page.reload();
  await shows(scoreCount, 3);
  await add(backup);
  await page.getByText("Everything in this file is already here.").waitFor();
  await shows(scoreCount, 3);
});

test("search, collections, details and deleting", async () => {
  await openBackup();
  await page.getByLabel("Search scores").fill("faure");
  await shows(titles, ["Après un rêve"]);
  await page.getByLabel("Search scores").fill("");
  await page.getByLabel("Show").selectOption({ label: "Recital" });
  await shows(titles, ["★ Prelude in C"]);
  await page.getByLabel("Show").selectOption("all");
  await button("Options for Old waltz").click();
  await page.getByLabel("Title").fill("<b>New</b> waltz");
  await button("Save").click();
  await page.locator(".score strong", { hasText: "<b>New</b> waltz" }).waitFor();
  await button("Options for <b>New</b> waltz").click();
  await button("Delete score").click();
  await button("Delete").click();
  await shows(scoreCount, 2);
  await page.reload();
  await shows(scoreCount, 2);
});

test("pages turn with keys, clicks, numbers and bookmarks", async () => {
  await openBackup();
  await page.getByRole("link", { name: /Prelude in C/ }).click();
  await onPage(1);
  assert.ok(await darkness() > 0.01, "the scanned page is drawn");
  await shoot("03-reader");
  await page.keyboard.press("PageDown");
  await onPage(2);
  await page.keyboard.press("ArrowLeft");
  await onPage(1);
  await page.locator(".stage").click({ position: { x: 1200, y: 300 } });
  await onPage(2);
  await page.getByLabel("Page", { exact: true }).fill("3");
  await page.keyboard.press("Enter");
  await onPage(3);
  await page.keyboard.press("PageDown");
  await onPage(3);
  await page.getByLabel("Bookmarks").selectOption({ label: "Coda (page 2)" });
  await onPage(2);
  await button("Two pages").click();
  await onPage(1);
  assert.equal(await page.locator(".pages canvas").count(), 2);
  await shoot("04-two-pages");
  await button("Two pages").click();
  await button("Fit width").click();
  await page.waitForFunction(() => { const s = document.querySelector(".stage"); return s.scrollHeight > s.clientHeight + 100; });
  await page.keyboard.press("PageDown");
  assert.ok(await page.locator(".stage").evaluate(s => s.scrollTop) > 100, "a tall page scrolls before it turns");
  await onPage(1);
  await button("Back").click();
  await page.getByRole("heading", { name: "Library" }).waitFor();
});

test("pen notes from the iPad are drawn on the page", async () => {
  await openBackup();
  await page.getByRole("link", { name: /Prelude in C/ }).click();
  await onPage(1);
  /** The part of the page in strong colour; the score itself is black and white. */
  const colour = () => page.locator(".pages canvas").first().evaluate(canvas => {
    const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
    let count = 0;
    for (let i = 0; i < data.length; i += 4) if (Math.abs(data[i] - data[i + 2]) > 100) count++;
    return count / (data.length / 4) > 0.001;
  });
  await shows(colour, false);
  await page.keyboard.press("PageDown");
  await onPage(2);
  await shows(colour, true);
  await shoot("08-notes");
  await button("Pen notes").click();
  await shows(colour, false);
  await button("Pen notes").click();
  await shows(colour, true);
  await page.reload();
  await onPage(1);
  await page.keyboard.press("PageDown");
  await onPage(2);
  await shows(colour, true);
  assert.equal(await page.getByText("Notes on iPad").isVisible(), false);
});

test("a JPEG 2000 page is decoded without network", async () => {
  await openBackup();
  await page.getByRole("link", { name: /Old waltz/ }).click();
  await onPage(1);
  assert.ok(await darkness() > 0.01);
});

test("a setlist plays through and can be changed", async () => {
  await openBackup();
  await page.getByRole("link", { name: "Setlists" }).click();
  await page.getByRole("link", { name: /Concert/ }).click();
  await shoot("05-setlist");
  await button("Start").click();
  const title = text => page.getByRole("heading", { name: text }).waitFor();
  for (const number of [1, 2, 3]) { await onPage(number); if (number < 3) await page.keyboard.press("PageDown"); }
  await page.keyboard.press("PageDown");
  await title("2/3 Old waltz");
  await onPage(1);
  await page.keyboard.press("PageDown");
  await title("3/3 Prelude in C");
  await onPage(1);
  await page.keyboard.press("PageUp");
  await title("2/3 Old waltz");
  await onPage(1);
  await page.keyboard.press("PageUp");
  await title("1/3 Prelude in C");
  await onPage(3);
  await page.keyboard.press("Escape");
  await button("Edit").click();
  await button("Move Old waltz up").click();
  await page.getByLabel("Add a score").selectOption({ label: "Après un rêve" });
  await button("Save").click();
  await page.waitForFunction(() => document.querySelectorAll(".list li").length === 4);
  assert.match(await page.locator(".list li").first().textContent(), /1\. Old waltz/);
});

test("a song changes key, scrolls and is saved to a file", async () => {
  await openBackup();
  await page.getByRole("link", { name: "Songs" }).click();
  await page.getByRole("link", { name: /Amazing Grace/ }).click();
  const chords = () => page.locator(".piece b").allTextContents().then(all => all.filter(Boolean).slice(0, 3));
  await shows(chords, ["A", "A7", "D"]);
  await shoot("06-song");
  await button("Lower key").click();
  await shows(chords, ["A♭", "A♭7", "D♭"]);
  await page.waitForTimeout(200);
  await page.reload();
  await shows(chords, ["A♭", "A♭7", "D♭"]);
  await button("Start scrolling").click();
  await page.waitForFunction(() => scrollY > 5);
  await button("Stop scrolling").click();
  const saving = page.waitForEvent("download");
  await button("Save file").click();
  // WebKit on Linux replaces the space.
  assert.match((await saving).suggestedFilename(), /^Amazing[ _]Grace\.cho$/);
});

test("a saved backup brings everything to another browser", async () => {
  await openBackup();
  await add({ name: "tune.txt", mimeType: "text/plain", buffer: Buffer.from("G   C\nHello world") });
  await page.getByText("Added 1 song.").waitFor();
  await button("Save backup").click();
  await shoot("09-save-backup");
  const saving = page.waitForEvent("download");
  await button("Save file").click();
  const download = await saving;
  assert.match(download.suggestedFilename(), /^SCOREVERSE[ _]\d{4}-\d\d-\d\d\.scoreversebackup$/);
  const other = await browser.newContext(), first = page;
  try {
    page = await other.newPage();
    await page.goto(app);
    assert.equal(await button("Save backup").isVisible(), false);
    await add({ name: "copy.scoreversebackup", mimeType: "", buffer: readFileSync(await download.path()) });
    await page.getByText("Added 3 scores, 2 songs, 1 setlist, pen notes on 1 page.").waitFor();
  } finally {
    page = first;
    await other.close();
  }
});

test("bad files are explained and nothing is added", async () => {
  await add([
    { name: "broken.pdf", mimeType: "application/pdf", buffer: Buffer.from("not a pdf") },
    { name: "broken.scoreversebackup", mimeType: "", buffer: Buffer.from("SCOREVERSE-BACKUP-1\nxx") },
    { name: "film.mov", mimeType: "video/quicktime", buffer: Buffer.from("x") },
    { name: "tune.txt", mimeType: "text/plain", buffer: Buffer.from("G   C\nHello world") },
  ]);
  const message = page.locator("#message");
  await message.getByText("Added 1 song.").waitFor();
  const text = await message.textContent();
  for (const part of ["broken.pdf: The PDF is damaged", "broken.scoreversebackup: This backup is damaged", "film.mov: Only PDFs"]) assert.ok(text.includes(part), text);
  // PDF.js notes in the console that it searched the broken file.
  assert.deepEqual(problems.splice(0), ["Warning: Indexing all PDF objects"]);
});

test("fits a phone", async () => {
  await page.setViewportSize({ width: 390, height: 800 });
  await openBackup();
  for (const screen of ["library", "setlists", "songs"]) {
    await page.goto(`${app}#${screen}`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), screen);
  }
  await page.getByRole("link", { name: /Amazing Grace/ }).click();
  await page.locator(".word").first().waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "song");
  await shoot("07-phone-song");
});
