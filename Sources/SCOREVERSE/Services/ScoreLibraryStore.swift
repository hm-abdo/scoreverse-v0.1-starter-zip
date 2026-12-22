import Foundation
import SwiftUI

@MainActor
final class ScoreLibraryStore: ObservableObject {
    @Published private(set) var scores: [ScoreDocument] = []
    private let metadataFileName = "score-library.json"

    init() { load() }

    var documentsDirectory: URL {
        FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
    }

    func fileURL(for score: ScoreDocument) -> URL {
        documentsDirectory.appendingPathComponent(score.fileName)
    }

    func importPDF(from sourceURL: URL) throws {
        let hasAccess = sourceURL.startAccessingSecurityScopedResource()
        defer { if hasAccess { sourceURL.stopAccessingSecurityScopedResource() } }

        let originalName = sourceURL.deletingPathExtension().lastPathComponent
        let safeName = originalName.replacingOccurrences(of: "/", with: "-")
        let storedName = "\(UUID().uuidString)-\(safeName).pdf"
        let destination = documentsDirectory.appendingPathComponent(storedName)
        try FileManager.default.copyItem(at: sourceURL, to: destination)

        let item = ScoreDocument(title: originalName, fileName: storedName)
        scores.insert(item, at: 0)
        save()
    }

    func markOpened(_ score: ScoreDocument) {
        guard let index = scores.firstIndex(where: { $0.id == score.id }) else { return }
        scores[index].lastOpened = .now
        save()
    }

    func delete(_ score: ScoreDocument) {
        try? FileManager.default.removeItem(at: fileURL(for: score))
        scores.removeAll { $0.id == score.id }
        save()
    }

    private var metadataURL: URL {
        documentsDirectory.appendingPathComponent(metadataFileName)
    }

    private func load() {
        guard let data = try? Data(contentsOf: metadataURL),
              let decoded = try? JSONDecoder().decode([ScoreDocument].self, from: data) else { return }
        scores = decoded.filter { FileManager.default.fileExists(atPath: fileURL(for: $0).path) }
    }

    private func save() {
        do {
            let data = try JSONEncoder().encode(scores)
            try data.write(to: metadataURL, options: .atomic)
        } catch {
            assertionFailure("Unable to save SCOREVERSE library: \(error)")
        }
    }
}
