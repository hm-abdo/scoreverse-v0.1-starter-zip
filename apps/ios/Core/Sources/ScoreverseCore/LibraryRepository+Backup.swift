import Foundation

/// What a restore added to the library.
public struct RestoreSummary: Equatable, Sendable {
    public var scores = 0
    public var songs = 0
    public var setlists = 0
    public var recordings = 0

    public init(scores: Int = 0, songs: Int = 0, setlists: Int = 0, recordings: Int = 0) {
        self.scores = scores
        self.songs = songs
        self.setlists = setlists
        self.recordings = recordings
    }
}

extension LibraryRepository {
    /// Lists everything that belongs in a backup. The index is copied into
    /// `workFolder` first, so the library can be used while files are packed.
    public func backupEntries(workFolder: URL) throws -> [BackupArchive.Entry] {
        let index = workFolder.appendingPathComponent(Self.databaseFileName)
        try database.run("VACUUM INTO ?", [.text(index.path)])
        var entries = [BackupArchive.Entry(path: Self.databaseFileName, source: index)]
        for score in try scores() {
            entries.append(.init(path: score.fileName, source: fileURL(for: score)))
            for name in annotationNames(score.id, in: directory) {
                let path = Self.annotationPath(score.id, name)
                entries.append(.init(path: path, source: directory.appendingPathComponent(path)))
            }
            for item in try media(scoreID: score.id) {
                entries.append(.init(path: "Media/\(item.fileName)", source: fileURL(for: item)))
            }
        }
        return entries
    }

    /// Adds what is in an unpacked backup and not in this library. Whatever is
    /// already here stays as it is, so restoring an old backup loses no newer work.
    public func merge(unpackedBackup folder: URL) throws -> RestoreSummary {
        let index = folder.appendingPathComponent(Self.databaseFileName)
        guard FileManager.default.fileExists(atPath: index.path) else { throw BackupError.notABackup }
        let (backupScores, backupMedia) = try contents(ofBackup: folder)

        let present = Set(try scores().map(\.id))
        var copied: [URL] = []
        func copy(_ path: String) throws {
            let source = folder.appendingPathComponent(path), target = directory.appendingPathComponent(path)
            let files = FileManager.default
            guard files.fileExists(atPath: source.path), !files.fileExists(atPath: target.path) else { return }
            try files.createDirectory(at: target.deletingLastPathComponent(), withIntermediateDirectories: true)
            copied.append(target)
            try files.copyItem(at: source, to: target)
        }

        var summary = RestoreSummary()
        try database.run("ATTACH DATABASE ? AS backup", [.text(index.path)])
        defer { try? database.execute("DETACH DATABASE backup") }
        do {
            // Files first: an index entry must never point to a file that is not there.
            for score in backupScores where !present.contains(score.id) {
                try copy(score.fileName)
                for name in annotationNames(score.id, in: folder) { try copy(Self.annotationPath(score.id, name)) }
            }
            for item in backupMedia { try copy("Media/\(item.fileName)") }

            try database.transaction {
                func count(_ table: String) throws -> Int {
                    try database.query("SELECT COUNT(*) FROM main.\(table)") { $0.int(0) }.first ?? 0
                }
                let tables = ["scores", "songs", "setlists", "media"]
                let before = try tables.map(count)
                try database.execute(Self.mergeStatements)
                let added = zip(try tables.map(count), before).map { $0.0 - $0.1 }
                summary = RestoreSummary(scores: added[0], songs: added[1], setlists: added[2], recordings: added[3])
            }
        } catch {
            for url in copied { try? FileManager.default.removeItem(at: url) }
            throw error
        }
        return summary
    }

    /// Opens the backup's own index, which also upgrades one made by an older version.
    private func contents(ofBackup folder: URL) throws -> ([ScoreDocument], [MediaItem]) {
        let backup = try LibraryRepository(directory: folder)
        guard backup.damagedIndexBackup == nil else { throw BackupError.damaged }
        let scores = try backup.scores()
        let media = try scores.flatMap { try backup.media(scoreID: $0.id) }
        // These names come from a file that may have been tampered with.
        for name in scores.map(\.fileName) + media.map(\.fileName) where name.contains("/") || !BackupArchive.isSafe(name) {
            throw BackupError.damaged
        }
        // The same for entries whose file is missing, which the lists above leave out.
        let unsafe = try backup.database.query("""
            SELECT 1 FROM scores WHERE file_name LIKE '%/%' UNION ALL SELECT 1 FROM media WHERE file_extension LIKE '%/%'
            """) { _ in true }
        guard unsafe.isEmpty else { throw BackupError.damaged }
        return (scores, media)
    }

    /// Parts such as bookmarks are added only along with the score they belong to.
    /// Otherwise a bookmark or setlist entry removed on purpose would come back.
    private static let mergeStatements = """
        CREATE TEMP TABLE new_items AS
            SELECT id FROM backup.scores WHERE id NOT IN (SELECT id FROM main.scores)
            UNION SELECT id FROM backup.collections WHERE id NOT IN (SELECT id FROM main.collections)
            UNION SELECT id FROM backup.setlists WHERE id NOT IN (SELECT id FROM main.setlists)
            UNION SELECT id FROM backup.songs WHERE id NOT IN (SELECT id FROM main.songs)
            UNION SELECT id FROM backup.media WHERE id NOT IN (SELECT id FROM main.media);
        INSERT INTO main.scores SELECT * FROM backup.scores WHERE id IN (SELECT id FROM new_items);
        INSERT INTO main.collections SELECT * FROM backup.collections WHERE id IN (SELECT id FROM new_items);
        INSERT INTO main.setlists SELECT * FROM backup.setlists WHERE id IN (SELECT id FROM new_items);
        INSERT INTO main.songs SELECT * FROM backup.songs WHERE id IN (SELECT id FROM new_items);
        INSERT INTO main.media SELECT * FROM backup.media WHERE id IN (SELECT id FROM new_items);
        INSERT OR IGNORE INTO main.collection_scores SELECT * FROM backup.collection_scores
            WHERE score_id IN (SELECT id FROM new_items) OR collection_id IN (SELECT id FROM new_items);
        INSERT OR IGNORE INTO main.bookmarks SELECT * FROM backup.bookmarks WHERE score_id IN (SELECT id FROM new_items);
        INSERT OR IGNORE INTO main.setlist_items SELECT * FROM backup.setlist_items
            WHERE setlist_id IN (SELECT id FROM new_items);
        INSERT OR IGNORE INTO main.media_notes SELECT * FROM backup.media_notes WHERE media_id IN (SELECT id FROM new_items);
        INSERT INTO main.timing_points SELECT * FROM backup.timing_points WHERE media_id IN (SELECT id FROM new_items);
        INSERT INTO main.practice_sessions (score_id, started_at, seconds)
            SELECT score_id, started_at, seconds FROM backup.practice_sessions AS old WHERE NOT EXISTS (
                SELECT 1 FROM main.practice_sessions AS now
                WHERE now.score_id = old.score_id AND now.started_at = old.started_at);
        DROP TABLE new_items;
        """

    /// Where a backup keeps a picture of a page's ink, for programs that cannot read Apple's ink format.
    /// Restoring ignores it: the ink itself is in the file next to it.
    public static func inkPicturePath(scoreID: UUID, pageIndex: Int) -> String {
        annotationPath(scoreID, "page-\(pageIndex + 1).png")
    }

    private static func annotationPath(_ scoreID: UUID, _ name: String) -> String {
        "Annotations/\(scoreID.uuidString)/\(name)"
    }

    private func annotationNames(_ scoreID: UUID, in folder: URL) -> [String] {
        let path = folder.appendingPathComponent("Annotations/\(scoreID.uuidString)").path
        return ((try? FileManager.default.contentsOfDirectory(atPath: path)) ?? [])
            .filter { $0.hasPrefix("page-") && $0.hasSuffix(".json") }.sorted()
    }
}
