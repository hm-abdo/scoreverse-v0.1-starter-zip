import initSqlJs from "sql.js";
import sqliteBinary from "embedded:sqlite";
import { emptyLibrary, inkPaths, makeBackup, merge, readBackup } from "./backup.js";
import { findScores, findSongs } from "./library.js";
import { closePDF, drawPage, openPDF } from "./pdf.js";
import { showReader } from "./reader.js";
import { importSong, readSong, setValue } from "./songs.js";
import { showSong } from "./song.js";
import * as store from "./store.js";
import { ask, download, h, newID, say } from "./ui.js";

const main = document.getElementById("main");
let library = emptyLibrary();
/** Undoes what the current screen set up, such as listeners. */
let leave = () => {};
const view = { text: "", scope: "all", sort: "added", songText: "" };

// ---- Changes

/** Saves first and shows afterwards, so the screen never promises something that was not kept. */
async function change(work, files) {
  const next = structuredClone(library);
  work(next);
  try {
    await store.save(next, files);
    library = next;
    return true;
  } catch (error) {
    say(error?.name === "QuotaExceededError"
      ? "There is not enough space in this browser. Nothing was changed."
      : `Not saved: ${error.message}`);
    return false;
  }
}

const nameOf = file => file.name.replace(/\.[^.]+$/, "");
let adding = Promise.resolve();
/** One batch after the other, so that two drops at once cannot overwrite each other. */
function addFiles(list) {
  const files = [...list]; // now, because the list empties once the picker is reset
  adding = adding.then(() => addBatch(files));
}

async function addBatch(files) {
  if (!files.length) return;
  const counts = { scores: 0, songs: 0, setlists: 0, notes: 0 }, problems = [];
  let isChanged = false;
  for (const file of files) {
    say(`Adding ${file.name} …`);
    try {
      if (/\.scoreversebackup$/i.test(file.name)) {
        const added = await addBackup(file);
        for (const kind of Object.keys(counts)) counts[kind] += added[kind];
        isChanged ||= added.isChanged;
      } else if (/\.pdf$/i.test(file.name) || file.type === "application/pdf") {
        await addPDF(file);
        counts.scores++;
      } else if (/\.(cho|chopro|chordpro|crd|pro|txt)$/i.test(file.name)) {
        if (file.size > 1_000_000) throw new Error("The file is too long for a song.");
        const song = { id: newID(), body: importSong(await file.text(), nameOf(file)), transpose: 0, added: Date.now() / 1000 };
        if (await change(next => next.songs.push(song))) counts.songs++;
      } else throw new Error("Only PDFs, SCOREVERSE backups and ChordPro or text files can be added.");
    } catch (error) {
      problems.push(`${file.name}: ${error.message}`);
    }
  }
  const parts = Object.entries(counts).filter(([, count]) => count)
    .map(([kind, count]) => (kind === "notes" ? `pen notes on ${count} ${count === 1 ? "page" : "pages"}`
      : `${count} ${count === 1 ? kind.slice(0, -1) : kind}`));
  say([parts.length ? `Added ${parts.join(", ")}.` : isChanged ? "Pen notes updated." : problems.length ? "" : "Everything in this file is already here.", ...problems]
    .filter(Boolean).join("\n"));
  if (parts.length || isChanged) {
    navigator.storage?.persist?.().catch(() => {});
    show();
  }
}

async function addPDF(file) {
  const pdf = await openPDF(file);
  const id = newID();
  const score = {
    id, title: nameOf(file), composer: "", arranger: "", instrument: "", key: "", difficulty: null, favorite: false,
    file: `${id}.pdf`, added: Date.now() / 1000, pages: pdf.numPages,
  };
  closePDF(pdf);
  if (!await change(next => next.scores.push(score), { files: [[score.file, file]] })) throw new Error("It was not saved.");
}

let sqlite;
const loadSQL = () => (sqlite ??= initSqlJs({ wasmBinary: sqliteBinary }));

async function saveBackup() {
  const confirmed = await ask({
    title: "Save a backup", confirm: "Save file",
    content: [
      h("p", {}, "This makes one file with your scores, setlists, songs and pen notes. Keep it as a safety copy, or move your music to the iPad:"),
      h("ol", {},
        h("li", {}, "Put the file where the iPad can reach it, for example in iCloud Drive (icloud.com)."),
        h("li", {}, "In the iPad app, choose Settings, then Backup, then Restore from backup.")),
      h("p", { className: "soft" }, "The iPad adds what it does not have yet. Changes to music that is already there are not transferred. Recordings are only in backups made on the iPad."),
    ],
  });
  if (!confirmed) return;
  say("Making the backup …");
  try {
    // After anything that is still being added.
    await adding;
    const { blob, missing } = await makeBackup(library, { SQL: await loadSQL(), readFile: store.readFile, newID });
    const now = new Date(), day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, "0")).join("-");
    download(`SCOREVERSE ${day}.scoreversebackup`, blob);
    say(["The backup is in your downloads.", missing.length && `Left out, because the PDF is missing: ${missing.join(", ")}.`].filter(Boolean).join("\n"));
  } catch (error) {
    say(`The backup was not made: ${error.message}`);
  }
}

async function addBackup(file) {
  const { library: added, files } = await readBackup(file, await loadSQL(), part => say(`Checking ${file.name} … ${Math.round(part * 100)} %`));
  const merged = merge(library, added);
  const kept = await change(next => Object.assign(next, merged.library), {
    // A tampered backup must not replace the PDF of a score that is already here.
    files: [
      ...merged.newScores.filter(score => !library.scores.some(s => s.file === score.file)).map(score => [score.file, files.get(score.file)]),
      ...merged.changed.map(path => [path, files.get(path)]),
    ],
    remove: merged.outdated,
  });
  if (!kept) throw new Error("It was not saved.");
  return { ...merged.counts, isChanged: merged.outdated.some(path => path.endsWith(".png")) };
}

// ---- First pages as pictures, drawn one at a time when they come into view

const pictures = new Map();
let drawing = Promise.resolve();

async function pictureOf(score) {
  const saved = await store.readFile(`preview/${score.id}`);
  if (saved) return saved;
  const file = await store.readFile(score.file);
  if (!file) throw new Error("missing");
  const pdf = await openPDF(file, { isPreview: true });
  try {
    const canvas = await drawPage(pdf, 0, { width: 180, height: 230 });
    const picture = await new Promise(resolve => canvas.toBlob(resolve, "image/webp", 0.85));
    await store.saveFile(`preview/${score.id}`, picture);
    return picture;
  } finally {
    closePDF(pdf);
  }
}

const watcher = new IntersectionObserver(entries => {
  for (const { isIntersecting, target } of entries) {
    if (!isIntersecting) continue;
    watcher.unobserve(target);
    drawing = drawing.then(async () => {
      if (!target.isConnected) return;
      const score = target.score;
      try {
        if (!pictures.has(score.id)) pictures.set(score.id, URL.createObjectURL(await pictureOf(score)));
        target.src = pictures.get(score.id);
      } catch {
        target.replaceWith(h("span", { className: "soft" }, "No preview"));
      }
    });
  }
}, { rootMargin: "200px" });

// ---- Library

const EMPTY_PICTURE = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
const pagesText = score => (score.pages ? `${score.pages} ${score.pages === 1 ? "page" : "pages"}` : "");
const chooseFiles = () => document.getElementById("files").click();
const link = (text, props) => h("button", { type: "button", ...props }, text);

function showLibrary() {
  if (!library.scores.length) return showWelcome();
  const results = h("div");
  function refresh() {
    const scores = findScores(library, view);
    results.replaceChildren(scores.length ? h("ul", { className: "grid" }, scores.map(card)) : h("p", { className: "soft" },
      view.text ? `No scores match “${view.text}”.` : "No scores here yet."));
  }
  if (!["all", "favorites", ...library.collections.map(c => c.id)].includes(view.scope)) view.scope = "all";
  main.replaceChildren(h("div", { className: "page" },
    h("h1", {}, "Library"),
    h("div", { className: "tools" },
      h("input", { type: "search", placeholder: "Title, composer, instrument…", "aria-label": "Search scores", value: view.text,
        oninput: event => { view.text = event.target.value; refresh(); } }),
      select("Show", view.scope, [["all", "All scores"], ["favorites", "Favorites"], ...library.collections.map(c => [c.id, c.name])],
        value => { view.scope = value; refresh(); }),
      select("Sort by", view.sort, [["added", "Newest first"], ["title", "Title"], ["composer", "Composer"]],
        value => { view.sort = value; refresh(); })),
    results));
  refresh();
}

const select = (label, value, options, onpick) => h("select", { "aria-label": label, onchange: event => onpick(event.target.value) },
  options.map(([id, text]) => h("option", { value: id, selected: id === value }, text)));

function card(score) {
  const image = h("img", { alt: "", src: EMPTY_PICTURE });
  image.score = score;
  watcher.observe(image);
  return h("li", { className: "score" },
    h("a", { href: `#score/${score.id}` },
      h("span", { className: "sheet" }, image),
      h("strong", {}, score.favorite && h("span", { className: "star", title: "Favorite" }, "★ "), score.title),
      score.composer && h("small", {}, score.composer),
      h("small", {}, [pagesText(score), score.key].filter(Boolean).join(" · "))),
    h("button", { type: "button", className: "more", "aria-label": `Options for ${score.title}`, onclick: () => editScore(score.id) }, "⋯"));
}

async function editScore(id) {
  const score = library.scores.find(s => s.id === id);
  const fields = [["title", "Title"], ["composer", "Composer"], ["instrument", "Instrument"], ["key", "Key"]]
    .map(([name, label]) => [name, h("input", { value: score[name] ?? "", "aria-label": label }), label]);
  const favorite = h("input", { type: "checkbox", checked: score.favorite, style: "width:auto;min-height:0;display:inline" });
  let deleting = false;
  const confirmed = await ask({
    title: score.title, confirm: "Save",
    content: [
      fields.map(([, input, label]) => h("label", {}, label, input)),
      h("label", {}, favorite, " Favorite"),
      link("Delete score", { className: "danger", onclick: event => { deleting = true; event.target.closest("dialog").close(""); } }),
    ],
  });
  if (deleting) return deleteScore(score);
  if (!confirmed) return;
  await change(next => {
    const changed = next.scores.find(s => s.id === id);
    for (const [name, input] of fields) changed[name] = input.value.trim();
    changed.title ||= score.title;
    changed.favorite = favorite.checked;
  });
  show();
}

async function deleteScore(score) {
  const confirmed = await ask({
    title: "Delete this score?", confirm: "Delete", danger: true,
    content: h("p", {}, `“${score.title}” will be removed from this browser. Your original file and your iPad are not changed.`),
  });
  if (!confirmed) return;
  await change(next => {
    next.scores = next.scores.filter(s => s.id !== score.id);
    next.bookmarks = next.bookmarks.filter(b => b.scoreID !== score.id);
    for (const group of [...next.collections, ...next.setlists]) group.scoreIDs = group.scoreIDs.filter(id => id !== score.id);
    delete next.ink[score.id];
    delete next.pictures[score.id];
    delete next.inkFiles[score.id];
  }, { remove: [score.file, `preview/${score.id}`, ...inkPaths(library, score.id)] });
  show();
}

function showWelcome() {
  main.replaceChildren(h("div", { className: "page empty" },
    h("h1", {}, "Your music, on this computer"),
    h("p", {}, "Add PDF scores, or open a backup from your iPad: in the app, choose Settings, then Backup, then Create backup."),
    h("div", { className: "row" },
      link("Add files", { className: "primary", onclick: chooseFiles }),
      link("Try an example song", { onclick: addExample })),
    h("p", { className: "soft" }, "Your music is kept in this browser. It is never uploaded.")));
}

async function addExample() {
  const body = [
    "{title: Amazing Grace}", "{artist: John Newton}", "{key: G}", "{duration: 1:30}",
    "{start_of_verse: Verse 1}", "A[G]mazing [G7]grace, how [C]sweet the [G]sound", "That saved a wretch like [D7]me",
    "I [G]once was [G7]lost, but [C]now am [G]found", "Was [Em]blind, but [D7]now I [G]see", "{end_of_verse}", "",
    "{start_of_verse: Verse 2}", "'Twas [G]grace that [G7]taught my [C]heart to [G]fear", "And grace my fears re[D7]lieved",
    "How [G]precious [G7]did that [C]grace ap[G]pear", "The [Em]hour I [D7]first be[G]lieved", "{end_of_verse}", "",
    "{start_of_verse: Verse 3}", "Through [G]many [G7]dangers, [C]toils and [G]snares", "I have already [D7]come",
    "'Tis [G]grace hath [G7]brought me [C]safe thus [G]far", "And [Em]grace will [D7]lead me [G]home", "{end_of_verse}",
  ].join("\n");
  const id = newID();
  if (await change(next => next.songs.push({ id, body, transpose: 0, added: Date.now() / 1000 }))) location.hash = `song/${id}`;
}

// ---- Setlists

function showSetlists() {
  const lists = [...library.setlists].sort((a, b) => a.name.localeCompare(b.name));
  main.replaceChildren(h("div", { className: "page" },
    h("h1", {}, "Setlists"),
    library.scores.length > 0 && h("div", { className: "tools" }, link("New setlist", { onclick: () => editSetlist() })),
    lists.length ? h("ul", { className: "list" }, lists.map(list => h("li", {},
      h("a", { href: `#setlist/${list.id}` }, h("strong", {}, list.name),
        h("small", {}, `${list.scoreIDs.length} ${list.scoreIDs.length === 1 ? "score" : "scores"}`)))))
      : h("p", { className: "soft" }, library.scores.length
        ? "A setlist plays several scores one after another, for a concert or a rehearsal."
        : "Add scores first, or open a backup from your iPad.")));
}

function showSetlist(id) {
  const list = library.setlists.find(l => l.id === id);
  if (!list) return (location.hash = "setlists");
  const scores = list.scoreIDs.map(scoreID => library.scores.find(s => s.id === scoreID));
  main.replaceChildren(h("div", { className: "page" },
    h("h1", {}, list.name),
    list.notes && h("p", { className: "soft", style: "white-space:pre-line" }, list.notes),
    h("div", { className: "tools" },
      link("Start", { className: "primary", disabled: !scores.length, onclick: () => (location.hash = `play/${id}/0`) }),
      link("Edit", { onclick: () => editSetlist(list) }),
      link("Delete", { className: "danger", onclick: async () => {
        if (await ask({ title: `Delete “${list.name}”?`, confirm: "Delete", danger: true, content: h("p", {}, "The scores stay in your library.") })
          && await change(next => { next.setlists = next.setlists.filter(l => l.id !== id); })) location.hash = "setlists";
      } })),
    h("ol", { className: "list" }, scores.map((score, index) => h("li", {},
      h("a", { href: `#play/${id}/${index}` }, h("strong", {}, `${index + 1}. ${score.title}`),
        h("small", {}, [score.composer, pagesText(score)].filter(Boolean).join(" · "))))))));
}

async function editSetlist(list) {
  const chosen = [...(list?.scoreIDs ?? [])];
  const name = h("input", { value: list?.name ?? "", required: true, "aria-label": "Name" });
  const items = h("ol", { className: "list" });
  const titleOf = id => library.scores.find(s => s.id === id).title;
  function refresh() {
    items.replaceChildren(...chosen.map((id, index) => h("li", { className: "row", style: "padding:8px 12px" },
      h("span", { style: "flex:1" }, titleOf(id)),
      link("↑", { "aria-label": `Move ${titleOf(id)} up`, disabled: index === 0, onclick: () => {
        [chosen[index - 1], chosen[index]] = [chosen[index], chosen[index - 1]];
        refresh();
      } }),
      link("✕", { "aria-label": `Remove ${titleOf(id)}`, onclick: () => { chosen.splice(index, 1); refresh(); } }))));
  }
  refresh();
  const picker = select("Add a score", "", [["", "Add a score…"], ...findScores(library, { sort: "title" }).map(s => [s.id, s.title])], value => {
    if (value) chosen.push(value);
    picker.value = "";
    refresh();
  });
  if (!await ask({ title: list ? "Edit setlist" : "New setlist", confirm: "Save", content: [h("label", {}, "Name", name), items, h("p", {}, picker)] })) return;
  const saved = { id: list?.id ?? newID(), name: name.value.trim() || "Setlist", notes: list?.notes ?? "", scoreIDs: chosen };
  if (!await change(next => {
    const at = next.setlists.findIndex(l => l.id === saved.id);
    if (at < 0) next.setlists.push(saved); else next.setlists[at] = saved;
  })) return;
  if (list) show(); else location.hash = `setlist/${saved.id}`;
}

// ---- Songs

function showSongs() {
  const songs = library.songs.map(song => ({ song, read: readSong(song) }));
  const results = h("div");
  function refresh() {
    const found = findSongs(songs, view.songText);
    results.replaceChildren(found.length ? h("ul", { className: "list" }, found.map(({ song, read }) => h("li", {},
      h("a", { href: `#song/${song.id}` }, h("strong", {}, read.title), read.artist && h("small", {}, read.artist)))))
      : h("p", { className: "soft" }, songs.length ? `No songs match “${view.songText}”.` : "Write a song, or add a ChordPro or text file."));
  }
  main.replaceChildren(h("div", { className: "page" },
    h("h1", {}, "Songs"),
    h("div", { className: "tools" },
      songs.length > 0 && h("input", { type: "search", placeholder: "Title, artist or lyrics", "aria-label": "Search songs", value: view.songText,
        oninput: event => { view.songText = event.target.value; refresh(); } }),
      link("New song", { onclick: () => editSong() }),
      !songs.length && link("Try an example song", { onclick: addExample })),
    results));
  refresh();
}

async function editSong(song) {
  const text = h("textarea", { value: song?.body ?? "{title: }\n{artist: }\n{key: }\n\n", spellcheck: false, "aria-label": "Song text" });
  const confirmed = await ask({
    title: song ? "Edit song" : "New song", confirm: "Save",
    content: [h("p", { className: "soft" }, "Put chords in square brackets in front of the letter they belong to: A[G]mazing grace."), text],
  });
  if (!confirmed) return;
  const body = readSong({ body: text.value, transpose: 0 }).title === "Untitled song" ? setValue("title", "New song", text.value) : text.value;
  const saved = { id: song?.id ?? newID(), body, transpose: song?.transpose ?? 0, added: song?.added ?? Date.now() / 1000 };
  await saveSong(saved);
  if (song) show(); else location.hash = `song/${saved.id}`;
}

const saveSong = song => change(next => {
  const at = next.songs.findIndex(s => s.id === song.id);
  if (at < 0) next.songs.push(song); else next.songs[at] = song;
});

async function deleteSong(song) {
  const confirmed = await ask({
    title: "Delete this song?", confirm: "Delete", danger: true,
    content: h("p", {}, `“${readSong(song).title}” will be removed from this browser.`),
  });
  if (confirmed && await change(next => { next.songs = next.songs.filter(s => s.id !== song.id); })) location.hash = "songs";
}

// ---- Moving between screens

function show() {
  leave();
  leave = () => {};
  const [screen = "library", id, position] = location.hash.slice(1).split("/");
  document.getElementById("backup").hidden = !library.scores.length && !library.songs.length;
  document.body.classList.toggle("playing", screen === "score" || screen === "play");
  const section = { score: "library", play: "setlists", setlist: "setlists", song: "songs" }[screen] ?? (screen || "library");
  for (const item of document.querySelectorAll("nav a")) {
    if (item.hash === `#${section}`) item.setAttribute("aria-current", "page"); else item.removeAttribute("aria-current");
  }
  if (screen === "setlists") showSetlists();
  else if (screen === "setlist") showSetlist(id);
  else if (screen === "songs") showSongs();
  else if (screen === "song") {
    const song = library.songs.find(s => s.id === id);
    if (!song) return (location.hash = "songs");
    leave = showSong(main, song, { save: saveSong, edit: () => editSong(library.songs.find(s => s.id === id)), remove: deleteSong });
  } else if (screen === "score" || screen === "play") {
    const list = screen === "play" ? library.setlists.find(l => l.id === id) : { scoreIDs: [id] };
    const scores = list?.scoreIDs.map(scoreID => library.scores.find(s => s.id === scoreID)).filter(Boolean) ?? [];
    if (!scores.length) return (location.hash = section);
    leave = showReader(main, {
      scores, start: Number(position) || 0, library, readFile: store.readFile,
      back: () => (location.hash = screen === "play" ? `setlist/${id}` : "library"),
    });
  } else showLibrary();
  main.focus({ preventScroll: true });
  if (screen !== "score" && screen !== "play") scrollTo(0, 0);
}

document.getElementById("backup").addEventListener("click", saveBackup);
document.getElementById("add").addEventListener("click", chooseFiles);
document.getElementById("files").addEventListener("change", event => {
  addFiles(event.target.files);
  event.target.value = "";
});
const hasFiles = event => event.dataTransfer?.types.includes("Files");
addEventListener("dragover", event => { if (hasFiles(event)) { event.preventDefault(); document.body.classList.add("dropping"); } });
addEventListener("dragleave", event => { if (!event.relatedTarget) document.body.classList.remove("dropping"); });
addEventListener("drop", event => {
  document.body.classList.remove("dropping");
  if (hasFiles(event)) { event.preventDefault(); addFiles(event.dataTransfer.files); }
});
addEventListener("hashchange", show);

async function start() {
  try {
    library = { ...emptyLibrary(), ...await store.loadLibrary() };
  } catch (error) {
    say(`This browser does not let SCOREVERSE keep files, so nothing can be saved. A private window can cause this. (${error.message})`);
  }
  show();
}
start();
