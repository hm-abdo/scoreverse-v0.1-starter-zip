import Combine
import Foundation
import ScoreverseCore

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

    // MARK: Bookmarks

    func bookmarks(for scoreID: UUID) -> [Bookmark] {
        do {
            return try repository?.bookmarks(scoreID: scoreID) ?? []
        } catch {
            notice = Notice(title: "Bookmarks could not be read", message: error.localizedDescription)
            return []
        }
    }

    func setBookmark(scoreID: UUID, pageIndex: Int, label: String) {
        change("Bookmark not saved") { try $0.setBookmark(scoreID: scoreID, pageIndex: pageIndex, label: label) }
    }

    func deleteBookmark(_ bookmark: Bookmark) {
        change("Bookmark not removed") { try $0.deleteBookmark(bookmark.id) }
    }

    // MARK: Helpers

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
