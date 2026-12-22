import Foundation

/// The ink on one page, plus the size of the canvas it was drawn on. The size
/// makes positions relative to the page, so ink still lines up when the page is
/// later shown at another size.
public struct PageAnnotation: Codable, Equatable, Sendable {
    public var formatVersion = 1
    public var canvasWidth: Double
    public var canvasHeight: Double
    /// PencilKit's own `PKDrawing` data, opaque to this module.
    public var drawing: Data

    public init(canvasWidth: Double, canvasHeight: Double, drawing: Data) {
        self.canvasWidth = canvasWidth
        self.canvasHeight = canvasHeight
        self.drawing = drawing
    }

    /// Factors that map the saved ink onto a canvas of another size.
    public func scale(toWidth width: Double, height: Double) -> (x: Double, y: Double) {
        guard canvasWidth > 0, canvasHeight > 0, width > 0, height > 0 else { return (1, 1) }
        return (width / canvasWidth, height / canvasHeight)
    }
}

/// Stores ink apart from the PDF, one file per page:
/// `Annotations/<score id>/page-<n>.json`, where n starts at 1.
public struct AnnotationStore: Sendable {
    private let root: URL

    public init(directory: URL) {
        root = directory.appendingPathComponent("Annotations", isDirectory: true)
    }

    private func folder(_ scoreID: UUID) -> URL {
        root.appendingPathComponent(scoreID.uuidString, isDirectory: true)
    }

    func fileURL(scoreID: UUID, pageIndex: Int) -> URL {
        folder(scoreID).appendingPathComponent("page-\(pageIndex + 1).json")
    }

    /// Returns nil when the page has no ink. Throws when ink exists but cannot
    /// be read; callers must then avoid saving over it.
    public func load(scoreID: UUID, pageIndex: Int) throws -> PageAnnotation? {
        let url = fileURL(scoreID: scoreID, pageIndex: pageIndex)
        guard FileManager.default.fileExists(atPath: url.path) else { return nil }
        return try JSONDecoder().decode(PageAnnotation.self, from: Data(contentsOf: url))
    }

    /// Saves a page's ink. Passing nil removes it.
    public func save(_ annotation: PageAnnotation?, scoreID: UUID, pageIndex: Int) throws {
        let url = fileURL(scoreID: scoreID, pageIndex: pageIndex)
        guard let annotation else {
            if FileManager.default.fileExists(atPath: url.path) {
                try FileManager.default.removeItem(at: url)
            }
            return
        }
        try FileManager.default.createDirectory(at: folder(scoreID), withIntermediateDirectories: true)
        try JSONEncoder().encode(annotation).write(to: url, options: .atomic)
    }

    /// Indexes of the pages that have ink.
    public func annotatedPages(scoreID: UUID) -> Set<Int> {
        let names = (try? FileManager.default.contentsOfDirectory(atPath: folder(scoreID).path)) ?? []
        return Set(names.compactMap { name in
            guard name.hasPrefix("page-"), name.hasSuffix(".json"),
                  let number = Int(name.dropFirst(5).dropLast(5)), number > 0 else { return nil }
            return number - 1
        })
    }

    public func removeAll(scoreID: UUID) throws {
        // The second path is the single-file format of the original starter.
        for url in [folder(scoreID), root.appendingPathComponent("\(scoreID.uuidString).drawing")]
        where FileManager.default.fileExists(atPath: url.path) {
            try FileManager.default.removeItem(at: url)
        }
    }
}
