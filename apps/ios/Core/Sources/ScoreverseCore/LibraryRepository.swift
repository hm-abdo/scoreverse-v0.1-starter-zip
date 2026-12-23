import Foundation

public enum LibraryError: LocalizedError, Equatable {
    case madeByNewerVersion

    public var errorDescription: String? {
        "This library was made by a newer version of SCOREVERSE. Update the app to open it."
    }
}

/// The library index (`score-library.sqlite`) and the score files beside it.
/// Use from one thread; the app uses it from the main thread.
public final class LibraryRepository {
    public static let databaseFileName = "score-library.sqlite"
    /// The V0.1 index. It is read once, then left untouched as a backup.
    static let v01IndexFileName = "score-library.json"

    public let directory: URL
    /// Set when a damaged index was replaced: the name its copy was kept under.
    public private(set) var damagedIndexBackup: String?
    private var database: SQLiteConnection

    /// Opens the library, creating or upgrading it if needed. A damaged database
    /// is set aside, never deleted, and rebuilt from the files on disk.
    public init(directory: URL) throws {
        self.directory = directory
        let url = directory.appendingPathComponent(Self.databaseFileName)
        do {
            database = try Self.openDatabase(at: url)
            try upgrade(rebuilding: false)
        } catch let error as SQLiteError where error.meansDamagedFile {
            let backup = "score-library.damaged-\(UUID().uuidString.prefix(8)).sqlite"
            // The unfinished-write journal belongs to the damaged file; keep them together.
            let journal = url.path + "-journal"
            if FileManager.default.fileExists(atPath: journal) {
                try FileManager.default.moveItem(
                    atPath: journal, toPath: directory.appendingPathComponent(backup).path + "-journal")
            }
            try FileManager.default.moveItem(at: url, to: directory.appendingPathComponent(backup))
            database = try Self.openDatabase(at: url)
            try upgrade(rebuilding: true)
            damagedIndexBackup = backup
        }
    }

    private static func openDatabase(at url: URL) throws -> SQLiteConnection {
        let connection = try SQLiteConnection(path: url.path)
        try connection.execute("PRAGMA foreign_keys = ON")
        let report = try connection.query("PRAGMA quick_check(1)") { $0.text(0) }
        guard report == ["ok"] else {
            throw SQLiteError(code: 11, message: report.first ?? "check failed") // 11: SQLITE_CORRUPT
        }
        return connection
    }

    // MARK: Upgrades

    /// Each entry upgrades by one version. Never edit a released entry; add another.
    static let schema = [
        """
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
        """,
        """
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
        """,
        """
        CREATE TABLE songs (
            id TEXT PRIMARY KEY NOT NULL,
            body TEXT NOT NULL,
            transpose INTEGER NOT NULL DEFAULT 0,
            date_added REAL NOT NULL
        );
        """,
        """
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
        """
    ]

    private func upgrade(rebuilding: Bool) throws {
        let version = try database.query("PRAGMA user_version") { $0.int(0) }.first ?? 0
        guard version <= Self.schema.count else { throw LibraryError.madeByNewerVersion }
        guard version < Self.schema.count else { return }
        // One transaction: if anything fails, the next launch starts over cleanly.
        try database.transaction {
            for step in Self.schema[version...] { try database.execute(step) }
            if version == 0 {
                for score in try initialScores(rebuilding: rebuilding) { try insert(score) }
            }
            try database.execute("PRAGMA user_version = \(Self.schema.count)")
        }
    }

    /// Scores for a new database: those from V0.1, plus, when an index was
    /// damaged, any stored PDF that is not in that list.
    private func initialScores(rebuilding: Bool) throws -> [ScoreDocument] {
        let index = directory.appendingPathComponent(Self.v01IndexFileName)
        var scores: [ScoreDocument] = []
        var isIncomplete = rebuilding
        if FileManager.default.fileExists(atPath: index.path) {
            let data = try Data(contentsOf: index)
            if let decoded = try? JSONDecoder().decode([V01Score].self, from: data) {
                scores = decoded.map(\.document).filter(fileExists)
            } else {
                isIncomplete = true
                damagedIndexBackup = Self.v01IndexFileName
            }
        }
        if isIncomplete {
            let known = Set(scores.map(\.fileName))
            scores += try scoresFoundOnDisk().filter { !known.contains($0.fileName) }
        }
        var ids: Set<UUID> = [], names: Set<String> = []
        return scores.filter { ids.insert($0.id).inserted && names.insert($0.fileName).inserted }
    }

    private struct V01Score: Decodable {
        var id: UUID
        var title: String
        var fileName: String
        var dateAdded: Date
        var lastOpened: Date?
        var pageCount: Int?

        var document: ScoreDocument {
            ScoreDocument(id: id, title: title, fileName: fileName, dateAdded: dateAdded,
                          lastOpened: lastOpened, pageCount: pageCount)
        }
    }

    private func scoresFoundOnDisk() throws -> [ScoreDocument] {
        try FileManager.default.contentsOfDirectory(atPath: directory.path).compactMap { name in
            guard let parsed = ScoreFileName.parse(name) else { return nil }
            let path = directory.appendingPathComponent(name).path
            let attributes = try? FileManager.default.attributesOfItem(atPath: path)
            let date = attributes?[.modificationDate] as? Date ?? Date()
            return ScoreDocument(id: parsed.id, title: parsed.title, fileName: name, dateAdded: date)
        }
    }

    // MARK: Scores

    /// Every score whose PDF is present. Rows without a file are kept, in case it returns.
    public func scores() throws -> [ScoreDocument] {
        try database.query("""
            SELECT id, title, composer, arranger, instrument, musical_key, difficulty, is_favorite,
                   file_name, date_added, last_opened, page_count
            FROM scores
            """) { row in
            var score = ScoreDocument(id: try row.uuid(0), title: row.text(1), fileName: row.text(8),
                                      dateAdded: row.date(9), lastOpened: row.optionalDate(10),
                                      pageCount: row.optionalInt(11))
            score.composer = row.text(2)
            score.arranger = row.text(3)
            score.instrument = row.text(4)
            score.musicalKey = row.text(5)
            score.difficulty = row.optionalInt(6)
            score.isFavorite = row.int(7) != 0
            return score
        }
        .filter(fileExists)
    }

    public func insert(_ score: ScoreDocument) throws {
        try database.run("""
            INSERT INTO scores (title, composer, arranger, instrument, musical_key, difficulty, is_favorite,
                                file_name, date_added, last_opened, page_count, id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, Self.values(score))
    }

    public func update(_ score: ScoreDocument) throws {
        try database.run("""
            UPDATE scores SET title = ?, composer = ?, arranger = ?, instrument = ?, musical_key = ?,
                difficulty = ?, is_favorite = ?, file_name = ?, date_added = ?, last_opened = ?, page_count = ?
            WHERE id = ?
            """, Self.values(score))
    }

    /// Removes the score and everything attached to it, including its recordings.
    /// The PDF stays; see `removeFile`.
    public func delete(scoreID: UUID) throws {
        let media = try allMedia(where: "WHERE score_id = ?", [.text(scoreID.uuidString)])
        try database.run("DELETE FROM scores WHERE id = ?", [.text(scoreID.uuidString)])
        for item in media { try removeMediaFile(item) }
    }

    private static func values(_ score: ScoreDocument) -> [SQLiteValue] {
        [
            .text(score.title), .text(score.composer), .text(score.arranger), .text(score.instrument),
            .text(score.musicalKey), score.difficulty.map { .int($0) } ?? .null, .int(score.isFavorite ? 1 : 0),
            .text(score.fileName), .real(score.dateAdded.timeIntervalSince1970),
            score.lastOpened.map { .real($0.timeIntervalSince1970) } ?? .null,
            score.pageCount.map { .int($0) } ?? .null, .text(score.id.uuidString)
        ]
    }

    // MARK: Collections

    public func collections() throws -> [ScoreCollection] {
        var members: [UUID: Set<UUID>] = [:]
        _ = try database.query("SELECT collection_id, score_id FROM collection_scores") { row in
            members[try row.uuid(0), default: []].insert(try row.uuid(1))
        }
        return try database.query("SELECT id, name FROM collections ORDER BY name COLLATE NOCASE, id") { row in
            let id = try row.uuid(0)
            return ScoreCollection(id: id, name: row.text(1), scoreIDs: members[id] ?? [])
        }
    }

    @discardableResult
    public func createCollection(named name: String) throws -> UUID {
        let id = UUID()
        try database.run("INSERT INTO collections (id, name) VALUES (?, ?)", [.text(id.uuidString), .text(name)])
        return id
    }

    public func renameCollection(_ id: UUID, to name: String) throws {
        try database.run("UPDATE collections SET name = ? WHERE id = ?", [.text(name), .text(id.uuidString)])
    }

    /// Deletes the group only; its scores stay in the library.
    public func deleteCollection(_ id: UUID) throws {
        try database.run("DELETE FROM collections WHERE id = ?", [.text(id.uuidString)])
    }

    /// Saves a score's details together with the collections it belongs to.
    public func update(_ score: ScoreDocument, collectionIDs: Set<UUID>) throws {
        try database.transaction {
            try update(score)
            try database.run("DELETE FROM collection_scores WHERE score_id = ?", [.text(score.id.uuidString)])
            for id in collectionIDs {
                try database.run("INSERT INTO collection_scores (collection_id, score_id) VALUES (?, ?)",
                                 [.text(id.uuidString), .text(score.id.uuidString)])
            }
        }
    }

    // MARK: Setlists

    public func setlists() throws -> [Setlist] {
        var items: [UUID: [Setlist.Item]] = [:]
        _ = try database.query("SELECT setlist_id, id, score_id FROM setlist_items ORDER BY position") { row in
            items[try row.uuid(0), default: []].append(.init(id: try row.uuid(1), scoreID: try row.uuid(2)))
        }
        return try database.query("SELECT id, name, notes FROM setlists ORDER BY name COLLATE NOCASE, id") { row in
            let id = try row.uuid(0)
            return Setlist(id: id, name: row.text(1), notes: row.text(2), items: items[id] ?? [])
        }
    }

    /// Creates the setlist, or replaces the stored one with the same id.
    public func save(_ setlist: Setlist) throws {
        try database.transaction {
            try database.run("""
                INSERT INTO setlists (id, name, notes) VALUES (?, ?, ?)
                ON CONFLICT (id) DO UPDATE SET name = excluded.name, notes = excluded.notes
                """, [.text(setlist.id.uuidString), .text(setlist.name), .text(setlist.notes)])
            try database.run("DELETE FROM setlist_items WHERE setlist_id = ?", [.text(setlist.id.uuidString)])
            for (position, item) in setlist.items.enumerated() {
                try database.run("INSERT INTO setlist_items (id, setlist_id, score_id, position) VALUES (?, ?, ?, ?)",
                                 [.text(item.id.uuidString), .text(setlist.id.uuidString),
                                  .text(item.scoreID.uuidString), .int(position)])
            }
        }
    }

    public func deleteSetlist(_ id: UUID) throws {
        try database.run("DELETE FROM setlists WHERE id = ?", [.text(id.uuidString)])
    }

    // MARK: Songs

    public func songs() throws -> [Song] {
        try database.query("SELECT id, body, transpose, date_added FROM songs") { row in
            Song(id: try row.uuid(0), body: row.text(1), transpose: row.int(2), dateAdded: row.date(3))
        }
    }

    /// Creates the song, or replaces the stored one with the same id.
    public func save(_ song: Song) throws {
        try database.run("""
            INSERT INTO songs (id, body, transpose, date_added) VALUES (?, ?, ?, ?)
            ON CONFLICT (id) DO UPDATE SET body = excluded.body, transpose = excluded.transpose
            """, [.text(song.id.uuidString), .text(song.body), .int(song.transpose),
                  .real(song.dateAdded.timeIntervalSince1970)])
    }

    public func deleteSong(_ id: UUID) throws {
        try database.run("DELETE FROM songs WHERE id = ?", [.text(id.uuidString)])
    }

    // MARK: Recordings, audio and video

    public var mediaDirectory: URL { directory.appendingPathComponent("Media", isDirectory: true) }

    public func fileURL(for item: MediaItem) -> URL {
        mediaDirectory.appendingPathComponent(item.fileName)
    }

    /// Newest first. Items whose file is missing are left out.
    public func media(scoreID: UUID) throws -> [MediaItem] {
        try allMedia(where: "WHERE score_id = ?", [.text(scoreID.uuidString)])
            .filter { FileManager.default.fileExists(atPath: fileURL(for: $0).path) }
    }

    private func allMedia(where condition: String, _ values: [SQLiteValue]) throws -> [MediaItem] {
        try database.query("""
            SELECT id, score_id, kind, title, file_extension, date_added FROM media \(condition)
            ORDER BY date_added DESC, id
            """, values) { row in
            MediaItem(id: try row.uuid(0), scoreID: try row.uuid(1), kind: .init(rawValue: row.text(2)) ?? .audio,
                      title: row.text(3), fileExtension: row.text(4), dateAdded: row.date(5))
        }
    }

    /// Creates the item, or renames the stored one with the same id.
    public func save(_ item: MediaItem) throws {
        try database.run("""
            INSERT INTO media (id, score_id, kind, title, file_extension, date_added) VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT (id) DO UPDATE SET title = excluded.title
            """, [.text(item.id.uuidString), .text(item.scoreID.uuidString), .text(item.kind.rawValue),
                  .text(item.title), .text(item.fileExtension), .real(item.dateAdded.timeIntervalSince1970)])
    }

    /// Removes the item with its notes, page marks and file.
    public func delete(_ item: MediaItem) throws {
        try database.run("DELETE FROM media WHERE id = ?", [.text(item.id.uuidString)])
        try removeMediaFile(item)
    }

    private func removeMediaFile(_ item: MediaItem) throws {
        let url = fileURL(for: item)
        if FileManager.default.fileExists(atPath: url.path) { try FileManager.default.removeItem(at: url) }
    }

    /// Adds media files that are on disk but not in the library, for example a
    /// recording that was running when the app was closed. Returns how many.
    public func recoverMedia() throws -> Int {
        guard FileManager.default.fileExists(atPath: mediaDirectory.path) else { return 0 }
        let known = Set(try allMedia(where: "", []).map(\.id))
        let scoreIDs = Set(try scores().map(\.id))
        var count = 0
        for name in try FileManager.default.contentsOfDirectory(atPath: mediaDirectory.path) {
            let path = mediaDirectory.appendingPathComponent(name).path
            let attributes = try? FileManager.default.attributesOfItem(atPath: path)
            guard let item = MediaItem(fileName: name, dateAdded: attributes?[.modificationDate] as? Date ?? Date()),
                  !known.contains(item.id), scoreIDs.contains(item.scoreID) else { continue }
            try save(item)
            count += 1
        }
        return count
    }

    public func notes(mediaID: UUID) throws -> [MediaNote] {
        try database.query("SELECT id, time, text FROM media_notes WHERE media_id = ? ORDER BY time, id",
                           [.text(mediaID.uuidString)]) { row in
            MediaNote(id: try row.uuid(0), time: row.real(1), text: row.text(2))
        }
    }

    public func add(_ note: MediaNote, mediaID: UUID) throws {
        try database.run("INSERT INTO media_notes (id, media_id, time, text) VALUES (?, ?, ?, ?)",
                         [.text(note.id.uuidString), .text(mediaID.uuidString), .real(note.time), .text(note.text)])
    }

    public func deleteNote(_ id: UUID) throws {
        try database.run("DELETE FROM media_notes WHERE id = ?", [.text(id.uuidString)])
    }

    public func timingMap(mediaID: UUID) throws -> TimingMap {
        TimingMap(points: try database.query("SELECT time, page_index FROM timing_points WHERE media_id = ?",
                                             [.text(mediaID.uuidString)]) { row in
            TimingMap.Point(time: row.real(0), pageIndex: row.int(1))
        })
    }

    public func save(_ map: TimingMap, mediaID: UUID) throws {
        try database.transaction {
            try database.run("DELETE FROM timing_points WHERE media_id = ?", [.text(mediaID.uuidString)])
            for point in map.points {
                try database.run("INSERT INTO timing_points (media_id, time, page_index) VALUES (?, ?, ?)",
                                 [.text(mediaID.uuidString), .real(point.time), .int(point.pageIndex)])
            }
        }
    }

    // MARK: Practice history

    public func add(_ session: PracticeSession) throws {
        try database.run("INSERT INTO practice_sessions (score_id, started_at, seconds) VALUES (?, ?, ?)",
                         [.text(session.scoreID.uuidString), .real(session.start.timeIntervalSince1970), .real(session.seconds)])
    }

    public func practiceSessions() throws -> [PracticeSession] {
        try database.query("SELECT score_id, started_at, seconds FROM practice_sessions") { row in
            PracticeSession(scoreID: try row.uuid(0), start: row.date(1), seconds: row.real(2))
        }
    }

    // MARK: Bookmarks

    public func bookmarks(scoreID: UUID) throws -> [Bookmark] {
        try database.query("SELECT id, page_index, label FROM bookmarks WHERE score_id = ? ORDER BY page_index",
                           [.text(scoreID.uuidString)]) { row in
            Bookmark(id: try row.uuid(0), pageIndex: row.int(1), label: row.text(2))
        }
    }

    /// Adds a bookmark, or renames the one already on that page.
    public func setBookmark(scoreID: UUID, pageIndex: Int, label: String) throws {
        try database.run("""
            INSERT INTO bookmarks (id, score_id, page_index, label) VALUES (?, ?, ?, ?)
            ON CONFLICT (score_id, page_index) DO UPDATE SET label = excluded.label
            """, [.text(UUID().uuidString), .text(scoreID.uuidString), .int(pageIndex), .text(label)])
    }

    public func deleteBookmark(_ id: UUID) throws {
        try database.run("DELETE FROM bookmarks WHERE id = ?", [.text(id.uuidString)])
    }

    // MARK: Files

    public func fileURL(for score: ScoreDocument) -> URL {
        directory.appendingPathComponent(score.fileName)
    }

    private func fileExists(_ score: ScoreDocument) -> Bool {
        FileManager.default.fileExists(atPath: fileURL(for: score).path)
    }

    public func removeFile(for score: ScoreDocument) throws {
        guard fileExists(score) else { return }
        try FileManager.default.removeItem(at: fileURL(for: score))
    }
}
