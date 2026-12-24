// A song sheet: chords above the words, in any key, scrolling by itself.
import { displayChord, durationText, exportedText, parseDuration, readSong, setValue, wordsOf } from "./songs.js";
import { isTyping, keepAwake, PEDAL_KEYS } from "./reader.js";
import { download, h, say } from "./ui.js";

let textSize = 20;

export function showSong(main, song, { save, edit, remove }) {
  let read = readSong(song), frame = null, position = 0, last = 0;
  const sheet = h("article", { className: "song" }), key = h("span", { className: "key", role: "status" });
  const length = h("input", { style: "width:5.2em", "aria-label": "Length of the song", title: "Length of the song, for example 3:45" });
  const play = h("button", { type: "button", className: "primary", onclick: () => (frame ? stop() : start()) });
  const button = (text, label, onclick) => h("button", { type: "button", "aria-label": label, title: label, onclick }, text);

  function draw() {
    read = readSong(song);
    const details = [read.artist, read.capo && `Capo ${read.capo}`].filter(Boolean).join(" · ");
    sheet.style.fontSize = `${textSize}px`;
    sheet.replaceChildren(h("h1", {}, read.title), details && h("p", { className: "soft" }, details), ...read.lines.map(line));
    key.replaceChildren(read.key ? `Key ${displayChord(read.key)}` : "Key",
      h("small", {}, song.transpose ? `${song.transpose > 0 ? "+" : ""}${song.transpose}` : "Original"));
    length.value = durationText(read.duration ?? 180);
  }

  /** Changes are saved one after another; a failed one is taken back. */
  async function update(changed) {
    const before = song;
    song = { ...song, ...changed };
    draw();
    if (!await save(song)) { song = before; draw(); }
  }

  // ---- Scrolling: at an even speed the line being sung never leaves the screen.

  const bottom = () => document.documentElement.scrollHeight - innerHeight;
  function start() {
    if (bottom() < 2) return say("The whole song is already on the screen.");
    position = scrollY >= bottom() - 2 ? 0 : scrollY;
    last = 0;
    frame = requestAnimationFrame(tick);
    showPlay();
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame = null;
    showPlay();
  }
  function showPlay() {
    play.textContent = frame ? "Pause" : "Scroll";
    play.setAttribute("aria-label", frame ? "Stop scrolling" : "Start scrolling");
  }
  function tick(time) {
    // Someone moved the page: continue from there.
    if (Math.abs(scrollY - position) > 3) position = scrollY;
    // After an interruption, continue from here instead of jumping ahead.
    const elapsed = last ? Math.min((time - last) / 1000, 0.5) : 0;
    last = time;
    position = Math.min(position + bottom() / (read.duration ?? 180) * elapsed, bottom());
    scrollTo({ top: position, behavior: "instant" });
    if (position >= bottom()) return stop();
    frame = requestAnimationFrame(tick);
  }

  length.addEventListener("change", () => {
    const seconds = parseDuration(length.value.trim());
    if (!seconds || seconds > 3600) { say("Write the length as minutes and seconds, for example 3:45."); return draw(); }
    update({ body: setValue("duration", durationText(seconds), song.body) });
  });

  main.replaceChildren(
    h("div", { className: "song-bar" },
      button("−", "Lower key", () => update({ transpose: (song.transpose - 1) % 12 })), key,
      button("+", "Raise key", () => update({ transpose: (song.transpose + 1) % 12 })),
      button("A−", "Smaller text", () => { textSize = Math.max(12, textSize - 2); draw(); }),
      button("A+", "Larger text", () => { textSize = Math.min(48, textSize + 2); draw(); }),
      h("span", { className: "gap" }), length, play,
      h("button", { type: "button", onclick: edit }, "Edit"),
      h("button", { type: "button", onclick: () => download(`${read.title}.cho`, new Blob([exportedText(song)], { type: "text/plain" })) }, "Save file"),
      h("button", { type: "button", className: "danger", onclick: () => remove(song) }, "Delete")),
    sheet);
  draw();
  showPlay();

  const events = new AbortController();
  addEventListener("keydown", event => {
    if (isTyping(event) || !PEDAL_KEYS[event.key]) return;
    event.preventDefault();
    // A fifth of the screen stays visible, so the player does not lose the line.
    scrollBy({ top: PEDAL_KEYS[event.key] * innerHeight * 0.8, behavior: frame ? "instant" : "smooth" });
  }, { signal: events.signal });
  const wake = keepAwake();
  return () => { stop(); events.abort(); wake(); };
}

function line({ kind, text, lyrics, chorus }) {
  const name = `${kind}${chorus ? " chorus" : ""}`;
  if (kind !== "lyrics") return h("div", { className: name }, text ?? "");
  const hasChords = lyrics.chords.length > 0;
  return h("div", { className: `line${chorus ? " chorus" : ""}` }, wordsOf(lyrics).map(word =>
    h("span", { className: "word" }, word.map(([chord, piece]) => h("span", { className: "piece" },
      hasChords && h("b", {}, chord ? displayChord(chord) : ""), h("span", {}, piece || " "))))));
}
