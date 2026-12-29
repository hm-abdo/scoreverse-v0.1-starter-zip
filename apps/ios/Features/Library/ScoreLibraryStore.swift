import Combine
import Foundation
import ScoreverseCore
import UniformTypeIdentifiers

/// The library as the screens see it. File and database rules live in ScoreverseCore.
@MainActor
final class ScoreLibraryStore: ObservableObject {
    struct Notice: Equatable {
        var title: String
        var message: String
    }

    @Published private(set) var scores: [ScoreDocument] = []
    @Published private(set) var collections: [ScoreCollection] = []
    @Published private(set) var setlists: [Setlist] = []
    @Published private(set) var songs: [Song] = []
    @Published private(set) var isImporting = false
    @Published var notice: Notice?

    let annotations: AnnotationStore
    private let importer: ScoreImporter
    /// Nil when the library could not be opened; nothing is written in that case.
    private var repository: LibraryRepository?

    init(directory: URL = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]) {
        annotations = AnnotationStore(directory: directory)
        importer = ScoreImporter(directory: directory, inspector: PDFKitInspector())
        do {
            let repository = try LibraryRepository(directory: directory)
            self.repository = repository
            try reload()
            let recovered = try repository.recoverMedia()
            if recovered > 0 {
                notice = Notice(
                    title: "Recording recovered",
                    message: "SCOREVERSE closed before \(recovered == 1 ? "a file was" : "\(recovered) files were") saved. You will find it with its score."
                )
            }
            if let backup = repository.damagedIndexBackup {
                notice = Notice(
                    title: "Library repaired",
                    message: "The library list was damaged and has been rebuilt from your PDFs. The damaged file was kept as \(backup)."
                )
            }
        } catch {
            repository = nil
            notice = Notice(title: "Library could not be opened", message: error.localizedDescription)
        }
    }

    func score(_ id: UUID) -> ScoreDocument? {
        scores.first { $0.id == id }
    }

    func fileURL(for score: ScoreDocument) -> URL {
        importer.directory.appendingPathComponent(score.fileName)
    }

    // MARK: Scores

    /// Imports every file it can and reports the ones it could not.
    func importPDFs(from urls: [URL]) async {
        guard !isImporting else { return }
        guard let repository else { return reportUnavailable() }
        isImporting = true
        defer { isImporting = false }

        var failures: [String] = []
        for url in urls {
            do {
                let importer = self.importer
                // Copying can be slow, so it runs off the main thread.
                let score = try await Task.detached(priority: .userInitiated) {
                    try Self.importFile(at: url, using: importer)
                }.value
                do {
                    try repository.insert(score)
                } catch {
                    try? repository.removeFile(for: score)
                    throw error
                }
                try reload()
            } catch {
                failures.append("\(url.lastPathComponent): \(error.localizedDescription)")
            }
        }
        if !failures.isEmpty {
            notice = Notice(title: "Some files were not imported", message: failures.joined(separator: "\n"))
        }
    }

    func markOpened(_ score: ScoreDocument) {
        var updated = score
        updated.lastOpened = Date()
        change("Library not saved") { try $0.update(updated) }
    }

    func toggleFavorite(_ score: ScoreDocument) {
        var updated = score
        updated.isFavorite.toggle()
        change("Library not saved") { try $0.update(updated) }
    }

    func saveDetails(_ score: ScoreDocument, collectionIDs: Set<UUID>) {
        change("Details not saved") { try $0.update(score, collectionIDs: collectionIDs) }
    }

    func delete(_ score: ScoreDocument) {
        let annotations = self.annotations
        change("Score not fully deleted") {
            // Library first: if this fails, the score and its files stay intact.
            try $0.delete(scoreID: score.id)
            try $0.removeFile(for: score)
            try annotations.removeAll(scoreID: score.id)
        }
    }

    // MARK: Collections

    func createCollection(named name: String) {
        change("Collection not created") { try $0.createCollection(named: name) }
    }

    func renameCollection(_ collection: ScoreCollection, to name: String) {
        change("Collection not renamed") { try $0.renameCollection(collection.id, to: name) }
    }

    func deleteCollection(_ collection: ScoreCollection) {
        change("Collection not deleted") { try $0.deleteCollection(collection.id) }
    }

    // MARK: Setlists

    func setlist(_ id: UUID) -> Setlist? {
        setlists.first { $0.id == id }
    }

    func save(_ setlist: Setlist) {
        change("Setlist not saved") { try $0.save(setlist) }
    }

    func deleteSetlist(_ setlist: Setlist) {
        change("Setlist not deleted") { try $0.deleteSetlist(setlist.id) }
    }

    // MARK: Songs

    func song(_ id: UUID) -> Song? {
        songs.first { $0.id == id }
    }

    func save(_ song: Song) {
        change("Song not saved") { try $0.save(song) }
    }

    func deleteSong(_ song: Song) {
        change("Song not deleted") { try $0.deleteSong(song.id) }
    }

    /// Imports ChordPro files, and text files with chords above the words.
    func importSongs(from urls: [URL]) {
        var failures: [String] = []
        for url in urls {
            let hasAccess = url.startAccessingSecurityScopedResource()
            defer { if hasAccess { url.stopAccessingSecurityScopedResource() } }
            do {
                let data = try Data(contentsOf: url)
                // Older files are often in the Windows encoding rather than UTF-8.
                guard let text = String(data: data, encoding: .utf8) ?? String(data: data, encoding: .windowsCP1252) else {
                    throw CocoaError(.fileReadInapplicableStringEncoding)
                }
                let title = url.deletingPathExtension().lastPathComponent
                save(Song(body: SongText.imported(text, fallbackTitle: title)))
            } catch {
                failures.append("\(url.lastPathComponent): \(error.localizedDescription)")
            }
        }
        if !failures.isEmpty {
            notice = Notice(title: "Some files were not imported", message: failures.joined(separator: "\n"))
        }
    }

    // MARK: Recordings, audio and video

    var mediaDirectory: URL? { repository?.mediaDirectory }

    func fileURL(for item: MediaItem) -> URL {
        importer.directory.appendingPathComponent("Media").appendingPathComponent(item.fileName)
    }

    func media(for scoreID: UUID) -> [MediaItem] {
        read("Recordings could not be read", fallback: []) { try $0.media(scoreID: scoreID) }
    }

    func save(_ item: MediaItem) {
        change("Recording not saved") { try $0.save(item) }
    }

    func delete(_ item: MediaItem) {
        change("File not deleted") { try $0.delete(item) }
    }

    /// Copies an audio or video file into the library. Nil if that failed.
    func importMedia(from url: URL, scoreID: UUID) async -> MediaItem? {
        guard let repository else {
            reportUnavailable()
            return nil
        }
        let isVideo = UTType(filenameExtension: url.pathExtension)?.conforms(to: .movie) == true
        let item = MediaItem(scoreID: scoreID, kind: isVideo ? .video : .audio,
                             title: url.deletingPathExtension().lastPathComponent, fileExtension: url.pathExtension.lowercased())
        let target = repository.fileURL(for: item)
        do {
            // Videos are large, so the copy runs off the main thread.
            try await Task.detached(priority: .userInitiated) { try Self.copyFile(at: url, to: target) }.value
            try repository.save(item)
            return item
        } catch {
            try? FileManager.default.removeItem(at: target)
            notice = Notice(title: "File not imported", message: error.localizedDescription)
            return nil
        }
    }

    nonisolated private static func copyFile(at url: URL, to target: URL) throws {
        let hasAccess = url.startAccessingSecurityScopedResource()
        defer { if hasAccess { url.stopAccessingSecurityScopedResource() } }
        try FileManager.default.createDirectory(at: target.deletingLastPathComponent(), withIntermediateDirectories: true)
        // Under another name until complete, so a half copied file is never used.
        let partial = target.appendingPathExtension("part")
        defer { try? FileManager.default.removeItem(at: partial) }
        var coordinationError: NSError?
        var result: Result<Void, Error>?
        NSFileCoordinator().coordinate(readingItemAt: url, options: [], error: &coordinationError) { readable in
            result = Result {
                try FileManager.default.copyItem(at: readable, to: partial)
                try FileManager.default.moveItem(at: partial, to: target)
            }
        }
        if let result { return try result.get() }
        throw coordinationError ?? CocoaError(.fileReadUnknown)
    }

    func notes(for item: MediaItem) -> [MediaNote] {
        read("Notes could not be read", fallback: []) { try $0.notes(mediaID: item.id) }
    }

    func add(_ note: MediaNote, to item: MediaItem) {
        change("Note not saved") { try $0.add(note, mediaID: item.id) }
    }

    func delete(_ note: MediaNote) {
        change("Note not deleted") { try $0.deleteNote(note.id) }
    }

    func timingMap(for item: MediaItem) -> TimingMap {
        read("Page turns could not be read", fallback: TimingMap()) { try $0.timingMap(mediaID: item.id) }
    }

    func save(_ map: TimingMap, for item: MediaItem) {
        change("Page turns not saved") { try $0.save(map, mediaID: item.id) }
    }

    // MARK: Practice history

    func addPractice(scoreID: UUID, start: Date, seconds: Double) {
        change("Practice time not saved") {
            try $0.add(PracticeSession(scoreID: scoreID, start: start, seconds: seconds))
        }
    }

    func practiceSummary() -> PracticeSummary {
        PracticeSummary(sessions: read("Practice history could not be read", fallback: []) { try $0.practiceSessions() })
    }

    // MARK: Bookmarks

    func bookmarks(for scoreID: UUID) -> [Bookmark] {
        read("Bookmarks could not be read", fallback: []) { try $0.bookmarks(scoreID: scoreID) }
    }

    func setBookmark(scoreID: UUID, pageIndex: Int, label: String) {
        change("Bookmark not saved") { try $0.setBookmark(scoreID: scoreID, pageIndex: pageIndex, label: label) }
    }

    func deleteBookmark(_ bookmark: Bookmark) {
        change("Bookmark not removed") { try $0.deleteBookmark(bookmark.id) }
    }

    // MARK: Backup

    /// Makes a backup in a temporary folder of its own. Nil if that failed.
    func makeBackup() async -> URL? {
        guard let repository else {
            reportUnavailable()
            return nil
        }
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent("Backup-\(UUID().uuidString)")
        do {
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            let entries = try repository.backupEntries(workFolder: folder)
            let scoreIDs = try repository.scores().map(\.id), ink = AnnotationStore(directory: repository.directory)
            let day = Date().formatted(.iso8601.year().month().day())
            let url = folder.appendingPathComponent("SCOREVERSE \(day).scoreversebackup")
            try await Task.detached(priority: .userInitiated) {
                let pictures = try InkPictures.make(for: scoreIDs, store: ink, in: folder)
                try BackupArchive.write(entries + pictures, to: url)
            }.value
            return url
        } catch {
            try? FileManager.default.removeItem(at: folder)
            notice = Notice(title: "Backup not made", message: error.localizedDescription)
            return nil
        }
    }

    func restoreBackup(from url: URL) async {
        guard let repository else { return reportUnavailable() }
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent("Restore-\(UUID().uuidString)")
        defer { try? FileManager.default.removeItem(at: folder) }
        do {
            // Unpacked and checked completely before the library is touched.
            try await Task.detached(priority: .userInitiated) {
                let archive = folder.appendingPathComponent("archive"), unpacked = folder.appendingPathComponent("unpacked")
                try Self.copyFile(at: url, to: archive)
                try FileManager.default.createDirectory(at: unpacked, withIntermediateDirectories: true)
                try BackupArchive.extract(archive, to: unpacked)
            }.value
            let added = try repository.merge(unpackedBackup: folder.appendingPathComponent("unpacked"))
            try reload()
            notice = Notice(
                title: "Backup restored",
                message: added == RestoreSummary() ? "Everything in this backup was already in your library."
                    : "Added: \(added.scores) scores, \(added.songs) songs, \(added.setlists) setlists, \(added.recordings) recordings."
            )
        } catch {
            notice = Notice(title: "Backup not restored", message: error.localizedDescription)
        }
    }

    // MARK: Helpers

    private func read<Value>(_ failureTitle: String, fallback: Value, _ work: (LibraryRepository) throws -> Value) -> Value {
        guard let repository else { return fallback }
        do {
            return try work(repository)
        } catch {
            notice = Notice(title: failureTitle, message: error.localizedDescription)
            return fallback
        }
    }

    /// Makes a change, then shows what is really stored, even if the change failed part-way.
    private func change(_ failureTitle: String, _ work: (LibraryRepository) throws -> Void) {
        guard let repository else { return reportUnavailable() }
        do {
            defer { try? reload() }
            try work(repository)
        } catch {
            notice = Notice(title: failureTitle, message: error.localizedDescription)
        }
    }

    private func reload() throws {
        guard let repository else { return }
        let (scores, collections) = (try repository.scores(), try repository.collections())
        setlists = try repository.setlists()
        songs = try repository.songs()
        self.scores = scores
        self.collections = collections
    }

    private func reportUnavailable() {
        notice = Notice(
            title: "Library unavailable",
            message: "The library could not be opened. Close and reopen SCOREVERSE, then try again."
        )
    }

    /// Files picked outside the app need permission (security scope), and
    /// coordination makes iCloud finish downloading them before the copy.
    nonisolated private static func importFile(at url: URL, using importer: ScoreImporter) throws -> ScoreDocument {
        let hasAccess = url.startAccessingSecurityScopedResource()
        defer { if hasAccess { url.stopAccessingSecurityScopedResource() } }

        var coordinationError: NSError?
        var result: Result<ScoreDocument, Error>?
        NSFileCoordinator().coordinate(readingItemAt: url, options: [], error: &coordinationError) { readable in
            result = Result { try importer.importFile(at: readable) }
        }
        if let result { return try result.get() }
        throw coordinationError ?? CocoaError(.fileReadUnknown)
    }
}
