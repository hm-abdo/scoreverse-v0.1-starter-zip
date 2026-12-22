import Foundation
import PDFKit
import ScoreverseCore

struct PDFKitInspector: PDFInspecting {
    func pageCount(of url: URL) throws -> Int {
        guard let document = PDFDocument(url: url) else { throw ScoreImportError.notAPDF }
        guard !document.isLocked else { throw ScoreImportError.passwordProtected }
        return document.pageCount
    }
}
