import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import initSqlJs from "sql.js";
import { emptyLibrary, inkPath, makeBackup, merge, picturePath, readArchive, readBackup } from "../src/backup.js";
import { findScores } from "../src/library.js";
import {
  displayChord, durationText, exportedText, importSong, parseDuration, readSong, setValue, transposer, wordsOf,
} from "../src/songs.js";

// Both files were written by the iPad app's own code.
const ipad = JSON.parse(await readFile(new URL("ipad.json", import.meta.url)));
const backup = new Blob([await readFile(new URL("ipad.scoreversebackup", import.meta.url))]);
const SQL = await initSqlJs();

const shown = song => readSong(song).lines.map(line => line.kind === "lyrics"
  ? { chorus: line.chorus, kind: line.kind, words: wordsOf(line.lyrics) }
  : line.kind === "blank" ? { chorus: line.chorus, kind: line.kind }
  : { chorus: line.chorus, kind: line.kind, text: line.text });

test("chords move exactly as on the iPad", () => {
  assert.ok(ipad.transposed.length > 400);
  for (const { key, step, shown, chords } of ipad.transposed) {
    const moved = transposer(step, key);
    assert.deepEqual([moved.key, ...ipad.chords.map(moved.transpose)], [shown, ...chords], `${key} ${step}`);
  }
  for (const [written, display] of ipad.display) assert.equal(displayChord(written), display);
});

test("songs look exactly as on the iPad", async () => {
  const { library } = await readBackup(backup, SQL);
  const [song] = library.songs;
  assert.deepEqual(shown(song), ipad.song);
  assert.equal(readSong(song).key, ipad.songKey);
  assert.equal(exportedText(song), ipad.songExport);
  for (const { body, lines } of ipad.tricky) assert.deepEqual(shown({ body, transpose: 0 }), lines, body);
  for (const { source, body } of ipad.imported) assert.equal(importSong(source, "File"), body);
  assert.deepEqual([readSong(song).capo, readSong(song).duration], [2, 20]);
});

test("details and lengths", () => {
  assert.equal(setValue("duration", "1:05", "{title: A}\nWords"), "{title: A}\n{duration: 1:05}\nWords");
  assert.equal(setValue("title", "", "{t: A}\nWords"), "Words");
  assert.deepEqual(["3:45", "268", "1:00:05", "", "0", "3:", "-5", "1:2:3:4"].map(parseDuration), [225, 268, 3605, null, null, null, null, null]);
  assert.equal(durationText(65), "1:05");
});

test("a backup from the iPad opens", async () => {
  const { library, files } = await readBackup(backup, SQL);
  assert.deepEqual(library.scores.map(s => s.title).sort(), ["Après un rêve", "Old waltz", "Prelude in C"]);
  const prelude = library.scores.find(s => s.title === "Prelude in C");
  assert.deepEqual([prelude.composer, prelude.key, prelude.favorite, prelude.pages], ["J. S. Bach", "C major", true, 3]);
  assert.equal(await files.get(prelude.file).slice(0, 5).text(), "%PDF-");
  assert.deepEqual(library.collections.map(c => [c.name, c.scoreIDs]), [["Recital", [prelude.id]]]);
  assert.deepEqual(library.bookmarks, [{ scoreID: prelude.id, page: 1, label: "Coda" }]);
  assert.deepEqual(library.ink, { [prelude.id]: [1] });
  assert.deepEqual(Object.keys(library.pictures[prelude.id]), ["1"]);
  assert.equal(files.get(picturePath(prelude.id, 1)).size > 100, true);
  const [concert] = library.setlists;
  assert.equal(concert.notes, "Bring the stand");
  assert.deepEqual(concert.scoreIDs.map(id => library.scores.find(s => s.id === id).title), ["Prelude in C", "Old waltz", "Prelude in C"]);
});

test("damaged and foreign files are refused", async () => {
  const bytes = new Uint8Array(await backup.arrayBuffer());
  await assert.rejects(readArchive(new Blob(["%PDF-1.4"])), /not a SCOREVERSE backup/);
  await assert.rejects(readArchive(new Blob([])), /not a SCOREVERSE backup/);
  for (const size of [bytes.length - 1, bytes.length - 8, 200_000, 25]) {
    await assert.rejects(readArchive(new Blob([bytes.slice(0, size)])), /damaged/, `${size}`);
  }
  const changed = bytes.slice();
  changed[300_000] ^= 1;
  await assert.rejects(readArchive(new Blob([changed])), /damaged/);
});

test("opening a backup again adds nothing and keeps changes", async () => {
  const { library } = await readBackup(backup, SQL);
  const first = merge(emptyLibrary(), library);
  assert.deepEqual(first.counts, { scores: 3, collections: 1, setlists: 1, songs: 1, notes: 1 });
  first.library.scores[0].title = "My title";
  first.library.bookmarks = [];
  const second = merge(first.library, library);
  assert.deepEqual(second.library, first.library);
  assert.equal(second.newScores.length, 0);
});

test("pen notes follow the backup opened last", async () => {
  const { library } = await readBackup(backup, SQL);
  const id = Object.keys(library.ink)[0], path = page => picturePath(id, page);
  const start = merge(emptyLibrary(), library).library;
  const open = (ink, pictures) => merge(start, { ...library, ink: ink ? { [id]: ink } : {}, pictures: pictures ? { [id]: pictures } : {} });

  let next = open([0, 1], { 0: 5, 1: start.pictures[id][1] });
  assert.deepEqual([next.changed, next.outdated, next.library.ink[id]], [[path(0)], [], [0, 1]], "a page was added");
  next = merge(start, { ...library, inkFiles: { [id]: { 1: 9 } } });
  assert.deepEqual([next.changed, next.counts.notes], [[inkPath(id, 1)], 0], "ink itself is stored too");
  next = open([1], { 1: 6 });
  assert.deepEqual([next.changed, next.outdated], [[path(1)], []], "a page was changed");
  next = open(null, null);
  assert.deepEqual([next.changed, next.outdated, next.library.ink, next.library.pictures], [[], [path(1)], {}, {}], "erased");
  next = open([1, 2], null);
  assert.deepEqual([next.changed, next.outdated, next.library], [[], [], start], "an older app without pictures");
});

test("a backup made here holds the same as the one it came from", async () => {
  const { library, files } = await readBackup(backup, SQL);
  const bytes = async blob => new Uint8Array(await blob.arrayBuffer());
  let number = 0;
  const tools = { SQL, readFile: async path => files.get(path), newID: () => `item ${number++}` };
  const made = await makeBackup(library, tools);
  assert.deepEqual(made.missing, []);
  const again = await readBackup(made.blob, SQL);
  assert.deepEqual(again.library, library);
  for (const [path, blob] of again.files) {
    if (!path.endsWith(".sqlite")) assert.deepEqual(await bytes(blob), await bytes(files.get(path)), path);
  }
  const tables = async from => {
    const database = new SQL.Database(await bytes(from.get("score-library.sqlite")));
    const [{ values }] = database.exec("SELECT name, sql FROM sqlite_master ORDER BY name"), version = database.exec("PRAGMA user_version")[0].values;
    database.close();
    return [version, ...values.map(([name, sql]) => [name, sql?.replace(/\s+/g, " ")])];
  };
  assert.deepEqual(await tables(again.files), await tables(files), "the same tables as the iPad app");

  const lost = library.scores.find(s => s.title === "Old waltz");
  const partial = await makeBackup(library, { ...tools, readFile: async path => path === lost.file ? undefined : files.get(path) });
  assert.deepEqual(partial.missing, ["Old waltz"]);
  const rest = (await readBackup(partial.blob, SQL)).library;
  assert.deepEqual([rest.scores.length, rest.setlists[0].scoreIDs.length], [2, 2]);
});

test("search ignores accents and sorts like the iPad", async () => {
  const { library } = await readBackup(backup, SQL);
  const titles = query => findScores(library, query).map(s => s.title);
  assert.deepEqual(titles({ text: "FAURE reve" }), ["Après un rêve"]);
  assert.deepEqual(titles({ scope: "favorites" }), ["Prelude in C"]);
  assert.deepEqual(titles({ scope: library.collections[0].id }), ["Prelude in C"]);
  assert.deepEqual(titles({ sort: "composer" }), ["Après un rêve", "Prelude in C", "Old waltz"]);
  assert.deepEqual(titles({ sort: "title" }), ["Après un rêve", "Old waltz", "Prelude in C"]);
});
