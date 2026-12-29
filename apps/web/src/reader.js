// Shows scores page by page. Keys, pedals, clicks and buttons all end up in `turn`.
import { picturePath } from "./backup.js";
import { closePDF, drawPage, openPDF } from "./pdf.js";
import { h, say } from "./ui.js";

const settings = { spread: false, wide: false, notes: true };

/** Page Up and Page Down, arrows, space and Return: what page-turn pedals send. */
export const PEDAL_KEYS = {
  ArrowRight: 1, ArrowDown: 1, PageDown: 1, " ": 1, Enter: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1,
};
export const isTyping = event => event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey
  || document.querySelector("dialog[open]") || /^(INPUT|SELECT|TEXTAREA)$/.test(event.target.tagName)
  // Space and Return press the button that has the focus.
  || ((event.key === " " || event.key === "Enter") && event.target.closest?.("button, a"));

export function showReader(main, { scores, start, library, readFile, back }) {
  let position = Math.min(start, scores.length - 1), page = 0, pdf = null, isOpen = true;
  /** Rises with every change, so that a slow older drawing never replaces a newer one. */
  let latest = 0;
  const drawn = new Map();

  const title = h("h1", {}), number = h("input", { type: "text", inputMode: "numeric", "aria-label": "Page" }), total = h("span", {});
  const pages = h("div", { className: "pages" }), stage = h("div", { className: "stage" }, pages);
  const note = h("span", { className: "note", title: "This page has pen notes. To see them here, update the iPad app, make a new backup and open it." }, "✎ Notes on iPad");
  const bookmarks = h("select", { "aria-label": "Bookmarks", onchange: () => { go(Number(bookmarks.value)); bookmarks.selectedIndex = 0; } });
  const toggle = (name, text) => {
    const button = h("button", { type: "button", "aria-pressed": String(settings[name]), onclick: () => {
      settings[name] = !settings[name];
      button.setAttribute("aria-pressed", String(settings[name]));
      draw();
    } }, text);
    return button;
  };
  const showNotes = toggle("notes", "Pen notes");
  const reader = h("section", { className: "reader", "aria-label": "Score" },
    h("div", { className: "controls" },
      h("button", { type: "button", onclick: back }, "Back"),
      title, note, bookmarks,
      h("button", { type: "button", "aria-label": "Previous page", onclick: () => turn(-1) }, "‹"),
      number, total,
      h("button", { type: "button", "aria-label": "Next page", onclick: () => turn(1) }, "›"),
      showNotes, toggle("spread", "Two pages"), toggle("wide", "Fit width"),
      h("button", { type: "button", onclick: () => toggleFullScreen() }, "Full screen")),
    stage);
  main.replaceChildren(reader);

  const step = () => (settings.spread ? 2 : 1);

  async function open(at, atEnd = false) {
    const mine = ++latest;
    position = at;
    const score = scores[at];
    title.textContent = scores.length > 1 ? `${at + 1}/${scores.length}  ${score.title}` : score.title;
    pages.replaceChildren(h("p", {}, "Opening…"));
    const marks = library.bookmarks.filter(b => b.scoreID === score.id);
    const pictures = library.pictures[score.id] ?? {};
    showNotes.hidden = !Object.keys(pictures).length;
    note.hidden = !withoutPicture(score).length;
    bookmarks.hidden = !marks.length;
    bookmarks.replaceChildren(h("option", {}, "Bookmarks"), ...marks.map(b => h("option", { value: b.page }, `${b.label} (page ${b.page + 1})`)));
    close();
    try {
      const file = await readFile(score.file);
      if (!file) throw new Error("The PDF is missing in this browser. Delete the score and add it again.");
      const opened = await openPDF(file);
      if (mine !== latest || !isOpen) return closePDF(opened);
      pdf = opened;
      page = atEnd ? lastStart() : 0;
      await draw();
    } catch (error) {
      if (mine === latest) pages.replaceChildren(h("p", { role: "alert" }, error.message));
    }
  }

  function close() {
    if (pdf) closePDF(pdf);
    pdf = null;
    drawn.clear();
  }

  const withoutPicture = ({ id }) => (library.ink[id] ?? []).filter(index => !(index in (library.pictures[id] ?? {})));

  /** The page, with the pen notes on top. */
  async function drawWithNotes(index, fit) {
    const { id } = scores[position], hasNotes = settings.notes && index in (library.pictures[id] ?? {});
    const [canvas, picture] = await Promise.all([drawPage(pdf, index, fit), hasNotes && readNotes(id, index)]);
    if (picture) {
      canvas.getContext("2d").drawImage(picture, 0, 0, canvas.width, canvas.height);
      picture.close();
    }
    return canvas;
  }

  async function readNotes(id, index) {
    try {
      return await createImageBitmap(await readFile(picturePath(id, index)));
    } catch {
      say(`The pen notes on page ${index + 1} could not be shown.`);
      return null;
    }
  }

  const lastStart = () => pdf.numPages - 1 - (settings.spread ? (pdf.numPages - 1) % 2 : 0);

  function size() {
    // The padding around the pages and the gap between them.
    const width = (stage.clientWidth - 20 - 6 * (step() - 1)) / step();
    return settings.wide ? { width: width - 2 } : { width, height: stage.clientHeight - 20 };
  }

  function canvas(index, fit) {
    const key = [index, Math.floor(fit.width), Math.floor(fit.height ?? 0), settings.notes].join();
    if (!drawn.has(key)) {
      drawn.set(key, drawWithNotes(index, fit));
      drawn.get(key).catch(() => drawn.delete(key));
      // The page before, the ones shown and the ones after are enough.
      while (drawn.size > 6) drawn.delete(drawn.keys().next().value);
    }
    return drawn.get(key);
  }

  async function draw({ atEnd = false } = {}) {
    if (!pdf) return;
    const mine = ++latest, current = pdf;
    if (settings.spread) page -= page % 2;
    const shown = [page, page + 1].slice(0, step()).filter(index => index < pdf.numPages), fit = size();
    number.value = page + 1;
    total.textContent = `of ${pdf.numPages}`;
    // Keeps its place while invisible, so the music never moves because of it.
    note.style.visibility = shown.some(index => withoutPicture(scores[position]).includes(index)) ? "visible" : "hidden";
    try {
      const canvases = await Promise.all(shown.map(index => canvas(index, fit)));
      if (mine !== latest || !isOpen) return;
      pages.replaceChildren(...canvases);
      pages.dataset.page = String(page + 1);
      stage.scrollTop = atEnd ? stage.scrollHeight : 0;
      // Prepare the next page, so that turning is immediate.
      if (page + step() < current.numPages) canvas(page + step(), fit).catch(() => {});
    } catch {
      if (mine === latest && isOpen) pages.replaceChildren(h("p", { role: "alert" }, "This page could not be drawn."));
    }
  }

  function go(index) {
    if (!pdf || !Number.isInteger(index)) return;
    page = Math.min(Math.max(index, 0), pdf.numPages - 1);
    draw();
  }

  function turn(direction) {
    if (!pdf) return;
    // A page taller than the screen is read to its end first.
    const rest = direction > 0 ? stage.scrollHeight - stage.clientHeight - stage.scrollTop : stage.scrollTop;
    if (settings.wide && rest > 4) return stage.scrollBy({ top: direction * stage.clientHeight * 0.85, behavior: "instant" });
    const next = page + direction * step();
    if (next >= 0 && next < pdf.numPages) {
      page = next;
      draw({ atEnd: direction < 0 });
    } else if (scores[position + direction]) open(position + direction, direction < 0);
  }

  function toggleFullScreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else reader.requestFullscreen?.().catch(() => say("This browser does not allow full screen here."));
  }

  number.addEventListener("change", () => { go(Number(number.value) - 1); number.value = page + 1; number.blur(); });
  stage.addEventListener("click", event => {
    if (getSelection()?.toString()) return;
    const { left, width } = stage.getBoundingClientRect(), place = (event.clientX - left) / width;
    if (place > 0.65) turn(1); else if (place < 0.35) turn(-1);
  });
  const events = new AbortController();
  addEventListener("keydown", event => {
    if (isTyping(event)) return;
    if (event.key === "f") toggleFullScreen();
    else if (event.key === "Escape" && !document.fullscreenElement) back();
    else if (event.key === "Home") go(0);
    else if (event.key === "End") go(pdf ? pdf.numPages - 1 : 0);
    else if (PEDAL_KEYS[event.key]) turn(PEDAL_KEYS[event.key]);
    else return;
    event.preventDefault();
  }, { signal: events.signal });
  let waiting;
  const resizes = new ResizeObserver(() => { clearTimeout(waiting); waiting = setTimeout(draw, 120); });
  resizes.observe(stage);
  const wake = keepAwake();

  open(position);
  return () => {
    isOpen = false;
    events.abort();
    resizes.disconnect();
    clearTimeout(waiting);
    wake();
    close();
    if (document.fullscreenElement) document.exitFullscreen();
  };
}

/** Keeps the screen lit while music is open, where the browser allows it. */
export function keepAwake() {
  let lock, isWanted = true;
  const request = async () => {
    if (document.visibilityState !== "visible") return;
    try {
      lock = await navigator.wakeLock?.request("screen");
      if (!isWanted) lock?.release();
    } catch { /* not allowed here; the screen then dims as usual */ }
  };
  // The browser drops the lock whenever the page is hidden.
  document.addEventListener("visibilitychange", request);
  request();
  return () => {
    isWanted = false;
    document.removeEventListener("visibilitychange", request);
    lock?.release();
  };
}
