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

    private func makeDrawing(_ color: UIColor = .red) -> PKDrawing {
        let points = [CGPoint(x: 100, y: 100), CGPoint(x: 200, y: 200)].enumerated().map { index, location in
            PKStrokePoint(location: location, timeOffset: Double(index), size: CGSize(width: 3, height: 3),
                          opacity: 1, force: 1, azimuth: 0, altitude: .pi / 2)
        }
        let path = PKStrokePath(controlPoints: points, creationDate: Date())
        return PKDrawing(strokes: [PKStroke(ink: PKInk(.pen, color: color), path: path)])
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

    /// Red, green, blue and opacity (0 to 255) at a place given as a part of the picture's size.
    private func pixel(_ image: CGImage, _ x: Double, _ y: Double) throws -> [Int] {
        var bytes = [UInt8](repeating: 0, count: 4)
        let context = try XCTUnwrap(CGContext(
            data: &bytes, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 4,
            space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue))
        let (width, height) = (Double(image.width), Double(image.height))
        context.draw(image, in: CGRect(x: -(x * width).rounded(.down), y: -((1 - y) * height).rounded(.down), width: width, height: height))
        return bytes.map(Int.init)
    }

    func testInkPictureShowsTheWholePage() throws {
        for (color, isRed) in [(UIColor.red, true), (.black, false)] {
            let annotation = PageAnnotation(
                canvasWidth: 400, canvasHeight: 800, drawing: makeDrawing(color).dataRepresentation())
            var data: Data?
            UITraitCollection(userInterfaceStyle: .dark).performAsCurrent { data = InkPictures.picture(of: annotation) }
            let image = try XCTUnwrap(data.flatMap(UIImage.init(data:))?.cgImage)
            XCTAssertEqual([image.width, image.height], [1200, 2400])
            // The stroke runs from (100, 100) to (200, 200).
            let ink = try pixel(image, 150.0 / 400, 150.0 / 800)
            XCTAssertGreaterThan(ink[3], 200, "\(ink)")
            XCTAssertLessThan(ink[1], 90, "\(ink)")
            XCTAssertEqual(ink[0] > 150, isRed, "\(ink)")
            XCTAssertEqual(try pixel(image, 0.75, 0.75)[3], 0, "Transparent without ink")
        }
        XCTAssertNil(InkPictures.picture(of: PageAnnotation(canvasWidth: 400, canvasHeight: 800, drawing: Data([1, 2]))))
    }
}

@MainActor
final class SongPDFTests: XCTestCase {
    private func text(_ song: Song, _ style: SongStyle) throws -> (pages: Int, text: String) {
        let document = try XCTUnwrap(PDFDocument(data: SongPDF.render(song, style: style, usesLetterPaper: false)))
        return (document.pageCount, (document.string ?? "").replacingOccurrences(of: "\u{00A0}", with: " "))
    }

    func testPrintsEveryLineOverSeveralPages() throws {
        let lines = (1...120).map { "Line\($0) with [G]some [C]chords and enough words to be a normal line" }
        let song = Song(body: "{title: Long song}\n{key: G}\n" + lines.joined(separator: "\n"), transpose: 2)
        var style = SongStyle(encoded: nil)
        for twoColumns in [false, true] {
            style.hasTwoColumns = twoColumns
            let result = try text(song, style)
            XCTAssertGreaterThan(result.pages, 1)
            XCTAssertTrue(result.text.contains("Long song"))
            for number in 1...120 { XCTAssertTrue(result.text.contains("Line\(number)"), "Line \(number) is missing") }
        }
    }

    func testStyleSurvivesSaving() {
        var style = SongStyle(encoded: nil)
        style.typeface = .serif
        style.hasTwoColumns = true
        XCTAssertEqual(SongStyle(encoded: style.encoded), style)
        XCTAssertEqual(SongStyle(encoded: "nonsense"), SongStyle(encoded: nil))
    }
}

/// Plays real sound files through the player.
@MainActor
final class PlayerModelTests: XCTestCase {
    private var url: URL!
    private let item = MediaItem(scoreID: UUID(), kind: .recording, title: "Tone", fileExtension: "caf")

    override func setUp() async throws {
        url = FileManager.default.temporaryDirectory.appendingPathComponent(item.fileName)
        try DemoLibrary.writeTone(seconds: 10, to: url)
    }

    override func tearDown() async throws {
        try FileManager.default.removeItem(at: url)
    }

    /// Checks many times a second, and fails if the condition never holds.
    private func wait(_ what: String, seconds: Double = 15, until condition: () -> Bool) async throws {
        let limit = Date().addingTimeInterval(seconds)
        while !condition() {
            if Date() > limit { return XCTFail("Timed out: \(what)") }
            try await Task.sleep(for: .milliseconds(20))
        }
    }

    func testTurnsPagesAtTheirMarks() async throws {
        let player = PlayerModel()
        var pages: [(page: Int, time: Double)] = []
        player.onPage = { [unowned player] in pages.append(($0, player.clock.time)) }
        player.load(item, url: url, map: TimingMap(points: [.init(time: 0, pageIndex: 0), .init(time: 1, pageIndex: 4)]))
        try await wait("length") { player.duration > 0 }
        XCTAssertEqual(player.duration, 10, accuracy: 0.05)
        player.play()
        try await wait("second page") { pages.count == 2 }
        XCTAssertEqual(pages.map(\.page), [0, 4])
        XCTAssertEqual(pages[1].time, 1, accuracy: 0.2)
        player.unload()
    }

    func testLoopStaysBetweenAAndB() async throws {
        let player = PlayerModel()
        player.load(item, url: url, map: TimingMap())
        try await wait("length") { player.duration > 0 }
        player.loop.setStart(3)
        player.loop.setEnd(4)
        player.rate = 1.5
        player.seek(to: 3)
        player.play()
        var jumps = 0, last = 3.0, highest = 0.0
        try await wait("two jumps back") {
            let now = player.clock.time
            if now < last - 0.5 { jumps += 1 }
            (last, highest) = (now, max(highest, now))
            return jumps == 2
        }
        XCTAssertLessThan(highest, 4.4)
        player.unload()
    }

    func testLearnsPageTurns() async throws {
        let player = PlayerModel()
        player.load(item, url: url, map: TimingMap(points: [.init(time: 9, pageIndex: 7)]))
        player.startLearning(page: 0)
        try await wait("one second") { player.clock.time > 1 }
        player.pageChanged(to: 1)
        player.stopLearning()
        XCTAssertEqual(player.map.points.map(\.pageIndex), [0, 1], "Later marks are learned again")
        player.unload()
    }
}

/// Straightens and cleans a drawn photo of a page.
@MainActor
final class ScanProcessorTests: XCTestCase {
    private var url: URL!

    override func setUp() async throws {
        url = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try XCTUnwrap(DemoLibrary.photoOfPage().jpegData(compressionQuality: 0.9)).write(to: url)
    }

    override func tearDown() async throws {
        try FileManager.default.removeItem(at: url)
    }

    func testFindsThePaper() throws {
        // Apple's detection can answer differently from the second photo on.
        for attempt in 1...3 {
            let corners = ScanProcessor.corners(in: try ScanProcessor.image(at: url, maxSize: 1600))
            for (found, expected) in zip(corners.points, DemoLibrary.photoCorners) {
                XCTAssertEqual(found.x, expected.x, accuracy: 0.03, "Attempt \(attempt)")
                XCTAssertEqual(found.y, expected.y, accuracy: 0.03, "Attempt \(attempt)")
            }
        }
    }

    func testMakesAnEvenlyLitUprightPage() throws {
        let c = DemoLibrary.photoCorners.map { PageCorners.Point(x: $0.x, y: $0.y) }
        var page = ScanPage(photo: url)
        page.corners = try XCTUnwrap(PageCorners(topLeft: c[0], topRight: c[1], bottomRight: c[2], bottomLeft: c[3]))
        let image = try ScanProcessor.render(page)
        XCTAssertGreaterThan(image.height, image.width)
        let data = try XCTUnwrap(image.dataProvider?.data as Data?)
        func brightness(_ x: Double, _ y: Double) -> UInt8 {
            data[Int(y * Double(image.height)) * image.bytesPerRow + Int(x * Double(image.width))]
        }
        // Empty paper, in the light on the left and in the shadow on the right.
        for x in [0.05, 0.5, 0.95] { XCTAssertGreaterThan(brightness(x, 0.05), 240, "Paper at \(x)") }
        // The top staff line, searched for around its expected height.
        for x in [0.12, 0.5, 0.88] {
            let darkest = stride(from: 0.10, through: 0.18, by: 0.0005).map { brightness(x, $0) }.min()
            XCTAssertLessThan(try XCTUnwrap(darkest), 60, "Staff line at \(x)")
        }
        // Found automatically, the page must not keep a dark line of the table at its edges.
        page.corners = ScanProcessor.corners(in: try ScanProcessor.image(at: url, maxSize: 1600))
        let found = try ScanProcessor.render(page)
        let bytes = try XCTUnwrap(found.dataProvider?.data as Data?)
        let (width, height) = (found.width, found.height)
        func profile(_ place: (Int) -> (x: Int, y: Int), depth: Int) -> [UInt8] {
            (0..<depth).map { let p = place($0); return bytes[p.y * found.bytesPerRow + p.x] }
        }
        for step in 1..<20 {
            let x = width * step / 20, y = height * step / 20
            // The outer 6 % is empty paper on this page, so it must be white, without dark lines or gray streaks.
            for (name, values) in [
                ("top", profile({ (x, $0) }, depth: height * 6 / 100)),
                ("bottom", profile({ (x, height - 1 - $0) }, depth: height * 6 / 100)),
                ("left", profile({ ($0, y) }, depth: width * 6 / 100)),
                ("right", profile({ (width - 1 - $0, y) }, depth: width * 6 / 100))
            ] {
                XCTAssertGreaterThan(try XCTUnwrap(values.min()), 240, "\(name) edge at \(step)/20, from the edge inwards: \(values), corners \(page.corners.points)")
            }
        }
        page.corners = try XCTUnwrap(PageCorners(topLeft: c[0], topRight: c[1], bottomRight: c[2], bottomLeft: c[3]))
        page.turns = 1
        let turned = try ScanProcessor.render(page)
        XCTAssertEqual([turned.width, turned.height], [image.height, image.width])
    }

    func testWritesPDF() throws {
        let target = url.appendingPathExtension("pdf")
        defer { try? FileManager.default.removeItem(at: target) }
        try ScanProcessor.writePDF([ScanPage(photo: url), ScanPage(photo: url)], to: target)
        let document = try XCTUnwrap(PDFDocument(url: target))
        XCTAssertEqual(document.pageCount, 2)
        XCTAssertEqual(try XCTUnwrap(document.page(at: 0)).bounds(for: .mediaBox).height, 842, accuracy: 1)
        let size = try XCTUnwrap(FileManager.default.attributesOfItem(atPath: target.path)[.size] as? Int)
        XCTAssertLessThan(size, 4_000_000, "Pages are stored compressed")

        let notAPhoto = url.appendingPathExtension("txt")
        defer { try? FileManager.default.removeItem(at: notAPhoto) }
        try Data("text".utf8).write(to: notAPhoto)
        XCTAssertThrowsError(try ScanProcessor.writePDF([ScanPage(photo: notAPhoto)], to: target))
    }
}

@MainActor
final class BackupStoreTests: XCTestCase {
    func testBackupMovesALibraryToAnotherDevice() async throws {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: root) }
        let folders = ["old", "new"].map { root.appendingPathComponent($0) }
        for folder in folders { try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true) }
        let (old, new) = (ScoreLibraryStore(directory: folders[0]), ScoreLibraryStore(directory: folders[1]))
        let pdf = root.appendingPathComponent("Étude.pdf")
        try UIGraphicsPDFRenderer(bounds: CGRect(x: 0, y: 0, width: 100, height: 100)).writePDF(to: pdf) { $0.beginPage() }
        await old.importPDFs(from: [pdf])
        old.save(Song(body: "{title: Song}"))
        let id = try XCTUnwrap(old.scores.first).id
        // Page 1 has ink; the ink of page 2 is unreadable and must not stop the backup.
        for (page, drawing) in [PKDrawing().dataRepresentation(), Data([1, 2])].enumerated() {
            try AnnotationStore(directory: folders[0]).save(
                PageAnnotation(canvasWidth: 100, canvasHeight: 100, drawing: drawing), scoreID: id, pageIndex: page)
        }

        let made = await old.makeBackup()
        let backup = try XCTUnwrap(made)
        defer { try? FileManager.default.removeItem(at: backup.deletingLastPathComponent()) }
        let unpacked = root.appendingPathComponent("unpacked")
        try FileManager.default.createDirectory(at: unpacked, withIntermediateDirectories: true)
        try BackupArchive.extract(backup, to: unpacked)
        let names = try FileManager.default.contentsOfDirectory(atPath: unpacked.appendingPathComponent("Annotations/\(id.uuidString)").path)
        XCTAssertEqual(names.sorted(), ["page-1.json", "page-1.png", "page-2.json"])
        await new.restoreBackup(from: backup)
        XCTAssertEqual(new.notice?.title, "Backup restored")
        XCTAssertEqual(new.scores.map(\.title), ["Étude"])
        XCTAssertEqual(new.songs, old.songs)
        XCTAssertNotNil(PDFDocument(url: new.fileURL(for: try XCTUnwrap(new.scores.first))))
    }
}
