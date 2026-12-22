import Foundation

public struct LibraryLoadResult: Equatable, Sendable {
    public var scores: [ScoreDocument]
    /// Set when the index was damaged: the name its untouched copy was kept under.
    public var damagedIndexBackup: String?
}

/// Reads and writes the library index (`score-library.json`) and score files.
public struct LibraryRepository: Sendable {
    public static let indexFileName = "score-library.json"
    public let directory: URL

    public init(directory: URL) {
        self.directory = directory
    }

    private var indexURL: URL { directory.appendingPathComponent(Self.indexFileName) }

    public func fileURL(for score: ScoreDocument) -> URL {
        directory.appendingPathComponent(score.fileName)
    }

    /// Loads the library. A damaged index is set aside, never overwritten, and
    /// the list is rebuilt from the PDFs on disk. Throws if the index exists but
    /// cannot be read; callers must not save over it in that case.
    public func load() throws -> LibraryLoadResult {
        guard FileManager.default.fileExists(atPath: indexURL.path) else {
            return LibraryLoadResult(scores: [], damagedIndexBackup: nil)
        }
        let data = try Data(contentsOf: indexURL)
        if let decoded = try? JSONDecoder().decode([ScoreDocument].self, from: data) {
            let present = decoded.filter { FileManager.default.fileExists(atPath: fileURL(for: $0).path) }
            return LibraryLoadResult(scores: present, damagedIndexBackup: nil)
        }

        let rebuilt = try scoresFoundOnDisk()
        let backup = "score-library.damaged-\(UUID().uuidString.prefix(8)).json"
        try FileManager.default.moveItem(at: indexURL, to: directory.appendingPathComponent(backup))
        try save(rebuilt)
        return LibraryLoadResult(scores: rebuilt, damagedIndexBackup: backup)
    }

    public func save(_ scores: [ScoreDocument]) throws {
        let data = try JSONEncoder().encode(scores)
        try data.write(to: indexURL, options: .atomic)
    }

    public func removeFile(for score: ScoreDocument) throws {
        let url = fileURL(for: score)
        guard FileManager.default.fileExists(atPath: url.path) else { return }
        try FileManager.default.removeItem(at: url)
    }

    private func scoresFoundOnDisk() throws -> [ScoreDocument] {
        try FileManager.default.contentsOfDirectory(atPath: directory.path)
            .compactMap { name -> ScoreDocument? in
                guard let parsed = ScoreFileName.parse(name) else { return nil }
                let path = directory.appendingPathComponent(name).path
                let attributes = try? FileManager.default.attributesOfItem(atPath: path)
                let date = attributes?[.modificationDate] as? Date ?? Date()
                return ScoreDocument(id: parsed.id, title: parsed.title, fileName: name, dateAdded: date)
            }
            .sorted { $0.title.lowercased() < $1.title.lowercased() }
    }
}
