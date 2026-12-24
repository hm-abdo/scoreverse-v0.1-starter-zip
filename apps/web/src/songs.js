// Songs with chords (ChordPro text). The same rules as the iPad app's Song.swift
// and Chord.swift; test/unit.test.mjs compares the two.

const LETTERS = "CDEFGAB";
const NATURALS = [0, 2, 4, 5, 7, 9, 11];
const SHARPS = [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [3, 0], [3, 1], [4, 0], [4, 1], [5, 0], [5, 1], [6, 0]];
const FLATS = [[0, 0], [1, -1], [1, 0], [2, -1], [2, 0], [3, 0], [4, -1], [4, 0], [5, -1], [5, 0], [6, -1], [6, 0]];
const mod = (value, by) => ((value % by) + by) % by;

const pitch = note => mod(NATURALS[note.letter] + note.accidental, 12);
const noteText = note => LETTERS[note.letter] + ["bb", "b", "", "#", "##"][note.accidental + 2];
function noteAt(pitchClass, flats) {
  const [letter, accidental] = (flats ? FLATS : SHARPS)[pitchClass];
  return { letter, accidental };
}

/** Reads a note at the start of the text; gives the note and what follows. */
function readNote(text) {
  const letter = text ? LETTERS.indexOf(text[0]) : -1;
  if (letter < 0) return null;
  const accidental = "#♯".includes(text[1] || " ") ? 1 : "b♭".includes(text[1] || " ") ? -1 : 0;
  return { note: { letter, accidental }, rest: text.slice(accidental ? 2 : 1) };
}

const QUALITY = /^(?:maj|min|dim|aug|sus|add|alt|omit|no|m|M|[0-9#b♯♭+\-°øΔ^()/,])*$/;

/** Null when the text is not a chord, for example "N.C." or a word. */
export function parseChord(text) {
  const parts = text.split("/");
  const main = readNote(parts[0]);
  if (!main) return null;
  let suffix = main.rest, bass = null;
  if (parts.length > 1) {
    const last = readNote(parts[parts.length - 1]);
    if (parts.length === 2 && last && !last.rest) bass = last.note;
    else if (text.endsWith("6/9")) suffix += "/9";
    else return null;
  }
  return QUALITY.test(suffix) ? { root: main.note, suffix, bass } : null;
}

const chordText = chord => noteText(chord.root) + chord.suffix + (chord.bass ? "/" + noteText(chord.bass) : "");

/** With proper musical signs. */
export function displayChord(text) {
  if (!parseChord(text)) return text;
  return [...text].map((c, i) => (c === "#" ? "♯" : c === "b" && i > 0 ? "♭" : c)).join("");
}

/** Moves chords to another key and picks the right names: E♭ in B♭ major, D♯ in B major. */
export function transposer(semitones, key) {
  const same = semitones % 12 === 0;
  const trimmed = (key ?? "").trim();
  const tonic = key == null ? null : parseChord(trimmed.split(" ")[0]);
  let letterShift = null, flats = false, shownKey = key ?? null;
  if (tonic) {
    const minor = (tonic.suffix.startsWith("m") && !tonic.suffix.startsWith("maj")) || key.toLowerCase().includes("minor");
    const target = mod(pitch(tonic.root) + semitones, 12);
    flats = (minor ? [2, 7, 0, 5, 10, 3] : [5, 10, 3, 8, 1]).includes(target);
    const root = same ? tonic.root : noteAt(target, flats);
    letterShift = root.letter - tonic.root.letter;
    shownKey = noteText(root) + trimmed.slice(noteText(tonic.root).length);
  }
  function move(note) {
    if (same) return note;
    const target = mod(pitch(note) + semitones, 12);
    if (letterShift !== null) {
      const letter = mod(note.letter + letterShift, 7);
      const natural = NATURALS[letter];
      const accidental = mod(target - natural + 18, 12) - 6;
      const awkward = ([4, 11].includes(natural) && accidental === 1) || ([0, 5].includes(natural) && accidental === -1);
      if (Math.abs(accidental) <= 1 && (!awkward || note.accidental !== 0)) return { letter, accidental };
    }
    return noteAt(target, flats);
  }
  return {
    key: shownKey,
    transpose(text) {
      const chord = same ? null : parseChord(text);
      return chord ? chordText({ root: move(chord.root), suffix: chord.suffix, bass: chord.bass && move(chord.bass) }) : text;
    },
  };
}

// ---- Song text

const LONG_NAMES = {
  t: "title", st: "subtitle", c: "comment", ci: "comment", cb: "comment",
  comment_italic: "comment", comment_box: "comment", highlight: "comment",
  soc: "start_of_chorus", eoc: "end_of_chorus", sov: "start_of_verse", eov: "end_of_verse",
  sob: "start_of_bridge", eob: "end_of_bridge", sot: "start_of_tab", eot: "end_of_tab",
  sog: "start_of_grid", eog: "end_of_grid",
};

function directive(line) {
  const trimmed = line.trim();
  if (!trimmed.startsWith("{") || !trimmed.endsWith("}") || trimmed.length <= 2) return null;
  const [, name, value] = trimmed.slice(1, -1).match(/^([^: ]*)[: ]*([^]*)$/);
  const short = name.toLowerCase();
  return { name: Object.hasOwn(LONG_NAMES, short) ? LONG_NAMES[short] : short, value: value.trim() };
}

const splitLines = body => body.replace(/\r\n/g, "\n").split("\n");

export function valueOf(name, body) {
  for (const line of splitLines(body)) {
    const found = directive(line);
    if (found?.name === name) return found.value;
  }
  return null;
}

/** Changes a detail such as the title, adding or removing its line as needed. */
export function setValue(name, value, body) {
  const clean = value.replace(/\n/g, " ").replace(/}/g, ")").trim();
  const lines = splitLines(body);
  const at = lines.findIndex(line => directive(line)?.name === name);
  if (at >= 0) clean ? (lines[at] = `{${name}: ${clean}}`) : lines.splice(at, 1);
  else if (clean) {
    const order = ["title", "subtitle", "artist", "key", "capo"];
    const mine = order.includes(name) ? order.indexOf(name) : order.length;
    const after = lines.findLastIndex(line => {
      const place = order.indexOf(directive(line)?.name);
      return place >= 0 && place < mine;
    });
    lines.splice(after + 1, 0, `{${name}: ${clean}}`);
  }
  return lines.join("\n");
}

function parseLyrics(source) {
  let text = "", rest = source;
  const chords = [];
  for (;;) {
    const open = rest.indexOf("["), close = open < 0 ? -1 : rest.indexOf("]", open);
    if (close < 0) break; // a bracket that is never closed is ordinary text
    text += rest.slice(0, open);
    chords.push({ offset: text.length, name: rest.slice(open + 1, close) });
    rest = rest.slice(close + 1);
  }
  return { text: text + rest, chords };
}

function lyricsSource({ text, chords }) {
  let result = "", position = 0;
  for (const chord of chords) {
    result += text.slice(position, chord.offset) + `[${chord.name}]`;
    position = Math.max(position, chord.offset);
  }
  return result + text.slice(position);
}

/** The line split into words, each made of [chord, text] pieces that must stay together. */
export function wordsOf({ text, chords }) {
  const cuts = new Set([0, ...chords.map(c => c.offset)]), starts = new Set([0]);
  for (let i = 1; i < text.length; i++) {
    if (text[i - 1] === " " && text[i] !== " ") { starts.add(i); cuts.add(i); }
  }
  const edges = [...cuts].sort((a, b) => a - b).concat(text.length);
  const words = [];
  for (let i = 0; i + 1 < edges.length; i++) {
    const start = edges[i], piece = text.slice(start, Math.max(start, edges[i + 1]));
    const here = chords.filter(c => c.offset === start).map(c => c.name);
    if (!piece && !here.length) continue;
    const pieces = here.slice(0, -1).map(name => [name, ""]);
    pieces.push([here.at(-1) ?? null, piece]);
    if (starts.has(start) || !words.length || words.at(-1).at(-1)[1].endsWith(" ")) words.push(pieces);
    else words.at(-1).push(...pieces);
  }
  return words;
}

const label = value => (value.startsWith("label=") ? value.slice(6).replace(/^"+|"+$/g, "") : value);
const capitalized = word => word[0].toUpperCase() + word.slice(1);

/** What to draw: { index, kind, text or lyrics, chorus }. */
export function songLines(body) {
  const result = [];
  let section = null;
  splitLines(body).forEach((line, index) => {
    const add = (kind, more) => result.push({ index, kind, chorus: section === "chorus", ...more });
    const found = directive(line);
    if (found) {
      const { name, value } = found;
      if (name.startsWith("start_of_")) {
        section = name.slice(9);
        if (label(value)) add("heading", { text: label(value) });
        else if (section === "chorus" || section === "bridge") add("heading", { text: capitalized(section) });
      } else if (name.startsWith("end_of_")) section = null;
      else if (name === "comment") add("comment", { text: value });
      else if (name === "chorus") add("heading", { text: label(value) || "Chorus" });
    } else if (section === "tab" || section === "grid") add("preformatted", { text: line });
    else if (line.startsWith("#")) return; // a note to the author, not shown
    else if (!line.trim()) add("blank");
    else add("lyrics", { lyrics: parseLyrics(line) });
  });
  return result;
}

/** The key as written, or else the first chord, which is usually the tonic. */
function writtenKey(body) {
  const key = valueOf("key", body);
  if (key) return key;
  for (const line of songLines(body)) {
    const first = line.kind === "lyrics" && line.lyrics.chords.map(c => parseChord(c.name)).find(Boolean);
    if (first) return noteText(first.root) + (first.suffix.startsWith("m") && !first.suffix.startsWith("maj") ? "m" : "");
  }
  return null;
}

/** Everything a song sheet shows, with chords in the chosen key. */
export function readSong(song) {
  const { body, transpose } = song;
  const moved = transposer(transpose, writtenKey(body));
  const lines = songLines(body).map(line => line.kind !== "lyrics" ? line : {
    ...line,
    lyrics: { text: line.lyrics.text, chords: line.lyrics.chords.map(c => ({ ...c, name: moved.transpose(c.name) })) },
  });
  const capo = parseInt(valueOf("capo", body) ?? "", 10);
  return {
    title: valueOf("title", body) || "Untitled song",
    artist: valueOf("artist", body) ?? valueOf("subtitle", body) ?? "",
    capo: capo > 0 ? capo : null,
    key: valueOf("key", body) ? moved.key : null,
    duration: parseDuration(valueOf("duration", body) ?? ""),
    lines,
  };
}

/** ChordPro text in the key now shown, for saving to a file. */
export function exportedText(song) {
  if (song.transpose % 12 === 0) return song.body;
  const shown = readSong(song), lines = splitLines(song.body);
  for (const line of shown.lines) if (line.kind === "lyrics") lines[line.index] = lyricsSource(line.lyrics);
  const text = lines.join("\n");
  return shown.key === null ? text : setValue("key", shown.key, text);
}

/** Reads "3:45", "1:02:03" or plain seconds. */
export function parseDuration(text) {
  const parts = text.split(":");
  if (parts.length > 3 || !parts.every(part => /^\d{1,5}$/.test(part) && +part <= 86400)) return null;
  return parts.reduce((total, part) => total * 60 + +part, 0) || null;
}
export const durationText = seconds => `${Math.floor(seconds / 60)}:${String(Math.round(seconds) % 60).padStart(2, "0")}`;

// ---- Import

/** Turns a text file into ChordPro. Chords on their own line above the words are moved into them. */
export function importSong(text, fallbackTitle) {
  const clean = text.replace(/\r\n/g, "\n").replace(/\uFEFF/g, "");
  const isChordPro = clean.split("\n").some(line => directive(line) || parseLyrics(line).chords.some(c => parseChord(c.name)));
  const body = isChordPro ? clean : convertChordLines(clean);
  return valueOf("title", body) === null ? setValue("title", fallbackTitle, body) : body;
}

function chordColumns(line) {
  const chords = [];
  for (const match of line.matchAll(/\S+/g)) {
    if (parseChord(match[0]) || match[0] === "N.C.") chords.push({ offset: match.index, name: match[0] });
    else if (match[0] !== "|" && match[0] !== "-") return null;
  }
  return chords.length ? chords : null;
}

function sectionName(line) {
  const name = line.trim().match(/^\[([^[]+)\]$/)?.[1];
  return name && !parseChord(name) ? name : null;
}

function convertChordLines(text) {
  const lines = text.split("\n"), result = [];
  for (let i = 0; i < lines.length; i++) {
    const section = sectionName(lines[i]), chords = section ? null : chordColumns(lines[i]);
    if (section) result.push(`{comment: ${section}}`);
    else if (!chords) result.push(lines[i]);
    else {
      const next = lines[i + 1];
      let words = "";
      if (next?.trim() && !chordColumns(next) && !sectionName(next)) { words = next; i++; }
      // Chords beyond the end of the words need spaces to stand on.
      result.push(lyricsSource({ text: words.padEnd(chords.at(-1).offset), chords }));
    }
  }
  return result.join("\n");
}
