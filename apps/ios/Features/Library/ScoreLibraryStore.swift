import Combine
import Foundation
import ScoreverseCore

/// The library as the screens see it. File rules live in ScoreverseCore.
@MainActor
final class ScoreLibraryStore: ObservableObject {
    struct Notice: Equatable {
        var title: String
        var message: String
    }

    @Published private(set) var scores: [ScoreDocument] = []
    @Published private(set) var isImporting = false
    @Published var notice: Notice?

    let annotations: AnnotationStore
    private let repository: LibraryRepository
    private let importer: ScoreImporter
    /// False when the index could not be read, so we never save over it.
    private var isLoaded = false

    init(directory: URL = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]) {
        repository = LibraryRepository(directory: directory)
        annotations = AnnotationStore(directory: directory)
        importer = ScoreImporter(directory: directory, inspector: PDFKitInspector())
        load()
    }

    func fileURL(for score: ScoreDocument) -> URL {
        repository.fileURL(for: score)
    }

    /// Imports every file it can and reports the ones it could not.
    func importPDFs(from urls: [URL]) async {
        guard !isImporting else { return }
        guard isLoaded else {
            notice = Notice(title: "Import unavailable", message: "The library could not be opened. Close and reopen SCOREVERSE, then try again.")
            return
        }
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
                    try update([score] + scores)
                } catch {
                    try? repository.removeFile(for: score)
                    throw error
                }
            } catch {
                failures.append("\(url.lastPathComponent): \(error.localizedDescription)")
            }
        }
        if !failures.isEmpty {
            notice = Notice(title: "Some files were not imported", message: failures.joined(separator: "\n"))
        }
    }

    func markOpened(_ score: ScoreDocument) {
        guard let index = scores.firstIndex(where: { $0.id == score.id }) else { return }
        var updated = scores
        updated[index].lastOpened = Date()
        do { try update(updated) } catch { report(error, title: "Library not saved") }
    }

    func delete(_ score: ScoreDocument) {
        do {
            // Index first: if this fails, the score and its files stay intact.
            try update(scores.filter { $0.id != score.id })
            try repository.removeFile(for: score)
            try annotations.removeAll(scoreID: score.id)
        } catch {
            report(error, title: "Score not fully deleted")
        }
    }

    private func load() {
        do {
            let result = try repository.load()
            scores = result.scores
            isLoaded = true
            if let backup = result.damagedIndexBackup {
                notice = Notice(
                    title: "Library repaired",
                    message: "The library list was damaged and has been rebuilt from your PDFs. The damaged file was kept as \(backup)."
                )
            }
        } catch {
            report(error, title: "Library could not be opened")
        }
    }

    /// Saves first, then shows, so the screen never claims more than the disk holds.
    private func update(_ newScores: [ScoreDocument]) throws {
        guard isLoaded else { throw CocoaError(.fileReadUnknown) }
        try repository.save(newScores)
        scores = newScores
    }

    private func report(_ error: Error, title: String) {
        notice = Notice(title: title, message: error.localizedDescription)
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
