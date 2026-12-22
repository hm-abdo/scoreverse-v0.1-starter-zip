import Foundation

public enum ScoreImportError: LocalizedError, Equatable {
    case notAPDF
    case passwordProtected
    case noPages

    public var errorDescription: String? {
        switch self {
        case .notAPDF: return "This file is not a readable PDF."
        case .passwordProtected: return "This PDF is password-protected. Remove the password and import it again."
        case .noPages: return "This PDF has no pages."
        }
    }
}

/// Opens a PDF and reports its page count, or throws `ScoreImportError`.
/// The app implements this with PDFKit; tests use a stand-in.
public protocol PDFInspecting: Sendable {
    func pageCount(of url: URL) throws -> Int
}

/// Copies a PDF into the library folder and describes it.
/// It does not touch the index: the caller adds the result to the library.
public struct ScoreImporter: Sendable {
    private let directory: URL
    private let inspector: any PDFInspecting

    public init(directory: URL, inspector: any PDFInspecting) {
        self.directory = directory
        self.inspector = inspector
    }

    public func importFile(at source: URL) throws -> ScoreDocument {
        let id = UUID()
        let title = source.deletingPathExtension().lastPathComponent
        let fileName = ScoreFileName.make(id: id, title: title)
        let destination = directory.appendingPathComponent(fileName)

        do {
            try FileManager.default.copyItem(at: source, to: destination)
            // Inspect our own copy, which nothing else can change meanwhile.
            let pages = try inspector.pageCount(of: destination)
            guard pages > 0 else { throw ScoreImportError.noPages }
            return ScoreDocument(id: id, title: title, fileName: fileName, pageCount: pages)
        } catch {
            try? FileManager.default.removeItem(at: destination)
            throw error
        }
    }
}
