import PDFKit
import PencilKit
import ScoreverseCore
import XCTest
@testable import SCOREVERSE

/// Runs in the simulator against the real PDFKit and PencilKit.
@MainActor
final class AnnotationPersistenceTests: XCTestCase {
    private var folder: URL!
    private var documents: URL!

    override func setUp() async throws {
        folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        documents = folder.appendingPathComponent("Documents")
        try FileManager.default.createDirectory(at: documents, withIntermediateDirectories: true)
    }

    override func tearDown() async throws {
        try FileManager.default.removeItem(at: folder)
    }

    private func makePDF(pages: Int) throws -> URL {
        let url = folder.appendingPathComponent("Test score.pdf")
        try UIGraphicsPDFRenderer(bounds: CGRect(x: 0, y: 0, width: 595, height: 842)).writePDF(to: url) { context in
            for _ in 0..<pages { context.beginPage() }
        }
        return url
    }

    private func makeDrawing() -> PKDrawing {
        let points = [CGPoint(x: 100, y: 100), CGPoint(x: 200, y: 200)].enumerated().map { index, location in
            PKStrokePoint(location: location, timeOffset: Double(index), size: CGSize(width: 3, height: 3),
                          opacity: 1, force: 1, azimuth: 0, altitude: .pi / 2)
        }
        let path = PKStrokePath(controlPoints: points, creationDate: Date())
        return PKDrawing(strokes: [PKStroke(ink: PKInk(.pen, color: .red), path: path)])
    }

    func testImportedScoreSurvivesRelaunch() async throws {
        let store = ScoreLibraryStore(directory: documents)
        await store.importPDFs(from: [try makePDF(pages: 2)])
        XCTAssertNil(store.notice)
        XCTAssertEqual(ScoreLibraryStore(directory: documents).scores.map(\.pageCount), [2])
    }

    func testBadFileDoesNotStopOthers() async throws {
        let bad = folder.appendingPathComponent("bad.pdf")
        try Data("not a pdf".utf8).write(to: bad)
        let store = ScoreLibraryStore(directory: documents)
        await store.importPDFs(from: [bad, try makePDF(pages: 1)])
        XCTAssertEqual(store.scores.map(\.title), ["Test score"])
        XCTAssertNotNil(store.notice)
    }

    func testInkIsRestoredAndScaledToNewPageSize() throws {
        let id = UUID()
        let store = AnnotationStore(directory: documents)

        let first = AnnotationController(scoreID: id, store: store) { XCTFail($0) }
        let canvas = first.canvas(forPage: 1)
        canvas.frame = CGRect(x: 0, y: 0, width: 595, height: 842)
        canvas.layoutIfNeeded()
        canvas.drawing = makeDrawing()
        first.canvasViewDrawingDidChange(canvas)
        first.saveAll()

        let reopened = AnnotationController(scoreID: id, store: store) { XCTFail($0) }
        let restored = reopened.canvas(forPage: 1)
        restored.frame = CGRect(x: 0, y: 0, width: 1190, height: 1684)
        restored.layoutIfNeeded()
        XCTAssertEqual(restored.drawing.strokes.count, 1)
        XCTAssertEqual(restored.drawing.bounds.midX, 300, accuracy: 10)
        XCTAssertTrue(reopened.canvas(forPage: 0).drawing.strokes.isEmpty)
    }

    func testUnplacedInkIsNeverOverwritten() throws {
        let id = UUID()
        let store = AnnotationStore(directory: documents)
        let saved = PageAnnotation(canvasWidth: 595, canvasHeight: 842, drawing: makeDrawing().dataRepresentation())
        try store.save(saved, scoreID: id, pageIndex: 0)

        let controller = AnnotationController(scoreID: id, store: store) { XCTFail($0) }
        let canvas = controller.canvas(forPage: 0) // never laid out
        controller.canvasViewDrawingDidChange(canvas)
        controller.saveAll()
        XCTAssertEqual(try store.load(scoreID: id, pageIndex: 0), saved)
    }
}
