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

/** Checks every file in the backup and gives them by path. Nothing is kept unless all are correct. */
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
  const files = new Map();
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
    if (files.has(path) || (await view(4)).getUint32(0) !== await checksum(content)) throw damaged();
    files.set(path, content);
    onProgress(at / blob.size);
  }
  if ((await view(4)).getUint32(0) !== files.size) throw damaged();
  return files;
}

export const emptyLibrary = () => ({ scores: [], collections: [], bookmarks: [], setlists: [], songs: [], ink: {} });

/** The library described by a backup's index, and the score files it needs. */
export async function readBackup(blob, SQL, onProgress) {
  const files = await readArchive(blob, onProgress);
  const index = files.get("score-library.sqlite");
  if (!index) throw new BackupError("This file is not a SCOREVERSE backup.");
  let database;
  try {
    database = new SQL.Database(new Uint8Array(await index.arrayBuffer()));
    return { library: readIndex(database, files), files };
  } catch (error) {
    throw error instanceof BackupError ? error : damaged();
  } finally {
    database?.close();
  }
}

function readIndex(database, files) {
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
    const [, id, page] = path.match(/^Annotations\/([^/]+)\/page-(\d+)\.json$/) ?? [];
    if (present.has(id)) (library.ink[id] ??= []).push(page - 1);
  }
  return library;
}

/** Adds what is missing. Like on the iPad, whatever is already here stays as it is. */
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
  for (const [id, pages] of Object.entries(added.ink)) if (!known.has(id)) result.ink[id] = pages;
  return { library: result, counts, newScores: added.scores.filter(score => !known.has(score.id)) };
}
