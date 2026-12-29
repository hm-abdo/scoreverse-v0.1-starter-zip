// Reads the iPad app's backup file (see BackupArchive.swift) and its index.

export class BackupError extends Error {}
const damaged = () => new BackupError("This backup is damaged or incomplete. Nothing was added.");
const HEADER = "SCOREVERSE-BACKUP-1\n";
const PIECE = 4 << 20;

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});

async function checksum(blob) {
  let state = 0xffffffff;
  // In pieces, so that large recordings need little memory.
  for (let at = 0; at < blob.size; at += PIECE) {
    const bytes = new Uint8Array(await blob.slice(at, at + PIECE).arrayBuffer());
    for (let i = 0; i < bytes.length; i++) state = CRC[(state ^ bytes[i]) & 0xff] ^ (state >>> 8);
  }
  return ~state >>> 0;
}

/** Checks every file in the backup and gives files and checksums by path. Nothing is kept unless all are correct. */
export async function readArchive(blob, onProgress = () => {}) {
  if (await blob.slice(0, HEADER.length).text() !== HEADER) {
    throw new BackupError("This file is not a SCOREVERSE backup.");
  }
  let at = HEADER.length;
  async function take(size) {
    if (at + size > blob.size) throw damaged();
    const part = blob.slice(at, at + size);
    at += size;
    return part;
  }
  const view = async size => new DataView(await (await take(size)).arrayBuffer());
  const files = new Map(), checksums = new Map();
  for (;;) {
    const length = (await view(4)).getUint32(0);
    if (length === 0xffffffff) break;
    if (length < 1 || length > 2048) throw damaged();
    let path;
    try {
      path = new TextDecoder("utf-8", { fatal: true }).decode(await (await take(length)).arrayBuffer());
    } catch { throw damaged(); }
    const size = Number((await view(8)).getBigUint64(0));
    const content = await take(size);
    const sum = await checksum(content);
    if (files.has(path) || (await view(4)).getUint32(0) !== sum) throw damaged();
    files.set(path, content);
    checksums.set(path, sum);
    onProgress(at / blob.size);
  }
  if ((await view(4)).getUint32(0) !== files.size) throw damaged();
  return { files, checksums };
}

/**
 * ink: the pages with pen notes, by score. pictures: the checksum of each picture of those notes, by score
 * and page. Backups made before V0.12 of the iPad app have no pictures. inkFiles: the same for the ink itself,
 * which only Apple's software can read; it is kept so that a backup made here is complete.
 */
export const emptyLibrary = () => ({ scores: [], collections: [], bookmarks: [], setlists: [], songs: [], ink: {}, pictures: {}, inkFiles: {} });
/** The place of a picture in a backup, and also in this browser. */
export const picturePath = (scoreID, page) => `Annotations/${scoreID}/page-${Number(page) + 1}.png`;
export const inkPath = (scoreID, page) => `Annotations/${scoreID}/page-${Number(page) + 1}.json`;
const inkKinds = [["pictures", picturePath], ["inkFiles", inkPath]];
/** Everything stored for a score's pen notes. */
export const inkPaths = (library, scoreID) =>
  inkKinds.flatMap(([kind, path]) => Object.keys(library[kind][scoreID] ?? {}).map(page => path(scoreID, page)));

/** The library described by a backup's index, and the score files it needs. */
export async function readBackup(blob, SQL, onProgress) {
  const { files, checksums } = await readArchive(blob, onProgress);
  const index = files.get("score-library.sqlite");
  if (!index) throw new BackupError("This file is not a SCOREVERSE backup.");
  let database;
  try {
    database = new SQL.Database(new Uint8Array(await index.arrayBuffer()));
    return { library: readIndex(database, files, checksums), files };
  } catch (error) {
    throw error instanceof BackupError ? error : damaged();
  } finally {
    database?.close();
  }
}

function readIndex(database, files, checksums) {
  const rows = sql => {
    const [result] = database.exec(sql);
    return (result?.values ?? []).map(values => Object.fromEntries(result.columns.map((name, i) => [name, values[i]])));
  };
  // The number of upgrades the library has had; see LibraryRepository.schema.
  const version = rows("PRAGMA user_version")[0].user_version;
  if (version > 4) throw new BackupError("This backup was made by a newer version of SCOREVERSE.");

  const library = emptyLibrary();
  library.scores = rows("SELECT * FROM scores").filter(row => files.has(row.file_name)).map(row => ({
    id: row.id, title: row.title, composer: row.composer, arranger: row.arranger, instrument: row.instrument,
    key: row.musical_key, difficulty: row.difficulty, favorite: row.is_favorite !== 0, file: row.file_name,
    added: row.date_added, pages: row.page_count,
  }));
  const present = new Set(library.scores.map(score => score.id));
  const members = rows("SELECT * FROM collection_scores");
  library.collections = rows("SELECT * FROM collections").map(({ id, name }) => ({
    id, name, scoreIDs: members.filter(m => m.collection_id === id && present.has(m.score_id)).map(m => m.score_id),
  }));
  library.bookmarks = rows("SELECT * FROM bookmarks ORDER BY page_index").filter(row => present.has(row.score_id))
    .map(row => ({ scoreID: row.score_id, page: row.page_index, label: row.label }));
  if (version >= 2) {
    const items = rows("SELECT * FROM setlist_items ORDER BY position");
    library.setlists = rows("SELECT * FROM setlists").map(({ id, name, notes }) => ({
      id, name, notes, scoreIDs: items.filter(i => i.setlist_id === id && present.has(i.score_id)).map(i => i.score_id),
    }));
  }
  if (version >= 3) {
    library.songs = rows("SELECT * FROM songs").map(row => ({
      id: row.id, body: row.body, transpose: row.transpose, added: row.date_added,
    }));
  }
  for (const path of files.keys()) {
    const [, id, page, type] = path.match(/^Annotations\/([^/]+)\/page-([1-9]\d*)\.(json|png)$/) ?? [];
    if (!present.has(id)) continue;
    if (type === "json") (library.ink[id] ??= []).push(page - 1);
    (library[type === "json" ? "inkFiles" : "pictures"][id] ??= {})[page - 1] = checksums.get(path);
  }
  return library;
}

/**
 * Adds what is missing. Like on the iPad, whatever is already here stays as it is. Only pen notes always follow
 * the backup opened last: they cannot be changed here, so nothing is lost.
 */
export function merge(library, added) {
  const result = structuredClone(library), counts = {};
  const known = new Set(library.scores.map(score => score.id));
  for (const kind of ["scores", "collections", "setlists", "songs"]) {
    const ids = new Set(library[kind].map(item => item.id));
    const fresh = added[kind].filter(item => !ids.has(item.id));
    result[kind].push(...fresh);
    counts[kind] = fresh.length;
  }
  for (const collection of result.collections) {
    const other = added.collections.find(c => c.id === collection.id);
    const extra = other?.scoreIDs.filter(id => !known.has(id) && !collection.scoreIDs.includes(id)) ?? [];
    collection.scoreIDs.push(...extra);
  }
  result.bookmarks.push(...added.bookmarks.filter(bookmark => !known.has(bookmark.scoreID)));
  const changed = [], outdated = [];
  for (const { id } of added.scores) {
    const pages = added.ink[id];
    // A backup from an older app says where notes are but not how they look; keep the pictures there are.
    if (known.has(id) && pages && !added.pictures[id]) continue;
    if (pages) result.ink[id] = pages; else delete result.ink[id];
    for (const [kind, path] of inkKinds) {
      const now = added[kind][id] ?? {}, before = library[kind][id] ?? {};
      if (added[kind][id]) result[kind][id] = now; else delete result[kind][id];
      changed.push(...Object.keys(now).filter(page => now[page] !== before[page]).map(page => path(id, page)));
      outdated.push(...Object.keys(before).filter(page => !(page in now)).map(page => path(id, page)));
    }
  }
  counts.notes = changed.filter(path => path.endsWith(".png")).length;
  return { library: result, counts, newScores: added.scores.filter(score => !known.has(score.id)), changed, outdated };
}

// ---- Making a backup

/** LibraryRepository.schema with all upgrades; test/unit.test.mjs compares the two. */
const SCHEMA_VERSION = 4;
const SCHEMA = `
CREATE TABLE scores (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    composer TEXT NOT NULL DEFAULT '',
    arranger TEXT NOT NULL DEFAULT '',
    instrument TEXT NOT NULL DEFAULT '',
    musical_key TEXT NOT NULL DEFAULT '',
    difficulty INTEGER,
    is_favorite INTEGER NOT NULL DEFAULT 0,
    file_name TEXT NOT NULL UNIQUE,
    date_added REAL NOT NULL,
    last_opened REAL,
    page_count INTEGER
);
CREATE TABLE collections (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL
);
CREATE TABLE collection_scores (
    collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
    score_id TEXT NOT NULL REFERENCES scores(id) ON DELETE CASCADE,
    PRIMARY KEY (collection_id, score_id)
);
CREATE INDEX collection_scores_by_score ON collection_scores(score_id);
CREATE TABLE bookmarks (
    id TEXT PRIMARY KEY NOT NULL,
    score_id TEXT NOT NULL REFERENCES scores(id) ON DELETE CASCADE,
    page_index INTEGER NOT NULL,
    label TEXT NOT NULL,
    UNIQUE (score_id, page_index)
);
CREATE TABLE setlists (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT ''
);
CREATE TABLE setlist_items (
    id TEXT PRIMARY KEY NOT NULL,
    setlist_id TEXT NOT NULL REFERENCES setlists(id) ON DELETE CASCADE,
    score_id TEXT NOT NULL REFERENCES scores(id) ON DELETE CASCADE,
    position INTEGER NOT NULL
);
CREATE INDEX setlist_items_by_setlist ON setlist_items(setlist_id, position);
CREATE INDEX setlist_items_by_score ON setlist_items(score_id);
CREATE TABLE songs (
    id TEXT PRIMARY KEY NOT NULL,
    body TEXT NOT NULL,
    transpose INTEGER NOT NULL DEFAULT 0,
    date_added REAL NOT NULL
);
CREATE TABLE media (
    id TEXT PRIMARY KEY NOT NULL,
    score_id TEXT NOT NULL REFERENCES scores(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    file_extension TEXT NOT NULL,
    date_added REAL NOT NULL
);
CREATE INDEX media_by_score ON media(score_id);
CREATE TABLE media_notes (
    id TEXT PRIMARY KEY NOT NULL,
    media_id TEXT NOT NULL REFERENCES media(id) ON DELETE CASCADE,
    time REAL NOT NULL,
    text TEXT NOT NULL
);
CREATE INDEX media_notes_by_media ON media_notes(media_id);
CREATE TABLE timing_points (
    media_id TEXT NOT NULL REFERENCES media(id) ON DELETE CASCADE,
    time REAL NOT NULL,
    page_index INTEGER NOT NULL,
    PRIMARY KEY (media_id, time)
);
CREATE TABLE practice_sessions (
    id INTEGER PRIMARY KEY,
    score_id TEXT NOT NULL REFERENCES scores(id) ON DELETE CASCADE,
    started_at REAL NOT NULL,
    seconds REAL NOT NULL
);
CREATE INDEX practice_sessions_by_score ON practice_sessions(score_id);
`;

/** The iPad app names PDFs like this, see ScoreFileName.swift. */
function fileName({ id, title, file }) {
  if (file.startsWith(`${id}-`) && !file.includes("/")) return file;
  let safe = title.replace(/[/\\:\p{Cc}]/gu, "-");
  while (new TextEncoder().encode(safe).length > 180) safe = [...safe].slice(0, -1).join("");
  return `${id}-${safe}.pdf`;
}

function makeIndex(library, SQL, newID) {
  const database = new SQL.Database();
  try {
    database.exec(`${SCHEMA} PRAGMA user_version = ${SCHEMA_VERSION};`);
    const insert = (table, row) => {
      const names = Object.keys(row);
      database.run(`INSERT INTO ${table} (${names}) VALUES (${names.map(() => "?")})`, Object.values(row));
    };
    for (const s of library.scores) {
      insert("scores", {
        id: s.id, title: s.title, composer: s.composer, arranger: s.arranger, instrument: s.instrument, musical_key: s.key,
        difficulty: s.difficulty, is_favorite: s.favorite ? 1 : 0, file_name: fileName(s), date_added: s.added, page_count: s.pages,
      });
    }
    for (const { id, name, scoreIDs } of library.collections) {
      insert("collections", { id, name });
      for (const scoreID of scoreIDs) insert("collection_scores", { collection_id: id, score_id: scoreID });
    }
    for (const { scoreID, page, label } of library.bookmarks) insert("bookmarks", { id: newID(), score_id: scoreID, page_index: page, label });
    for (const { id, name, notes, scoreIDs } of library.setlists) {
      insert("setlists", { id, name, notes });
      scoreIDs.forEach((scoreID, position) => insert("setlist_items", { id: newID(), setlist_id: id, score_id: scoreID, position }));
    }
    for (const { id, body, transpose, added } of library.songs) insert("songs", { id, body, transpose, date_added: added });
    return new Blob([database.export()]);
  } finally {
    database.close();
  }
}

function numberBytes(value, size) {
  const view = new DataView(new ArrayBuffer(size));
  if (size === 8) view.setBigUint64(0, BigInt(value)); else view.setUint32(0, value);
  return view.buffer;
}

/** Packs files as BackupArchive.swift does. */
export async function writeArchive(files) {
  const parts = [HEADER];
  for (const [path, blob] of files) {
    const name = new TextEncoder().encode(path);
    parts.push(numberBytes(name.length, 4), name, numberBytes(blob.size, 8), blob, numberBytes(await checksum(blob), 4));
  }
  parts.push(numberBytes(0xffffffff, 4), numberBytes(files.length, 4));
  return new Blob(parts, { type: "application/octet-stream" });
}

/**
 * A backup that the iPad app can restore. readFile gives a stored file by its path. Scores whose PDF is
 * gone cannot be included; their titles are in `missing`.
 */
export async function makeBackup(library, { SQL, readFile, newID }) {
  const files = [], missing = [];
  for (const score of library.scores) {
    const pdf = await readFile(score.file);
    if (!pdf) { missing.push(score); continue; }
    files.push([fileName(score), pdf]);
    for (const path of inkPaths(library, score.id)) {
      const ink = await readFile(path);
      if (ink) files.push([path, ink]);
    }
  }
  const gone = new Set(missing.map(score => score.id)), stays = id => !gone.has(id);
  const only = groups => groups.map(group => ({ ...group, scoreIDs: group.scoreIDs.filter(stays) }));
  const index = makeIndex({
    ...library, scores: library.scores.filter(score => stays(score.id)), bookmarks: library.bookmarks.filter(b => stays(b.scoreID)),
    collections: only(library.collections), setlists: only(library.setlists),
  }, SQL, newID);
  return { blob: await writeArchive([["score-library.sqlite", index], ...files]), missing: missing.map(score => score.title) };
}
