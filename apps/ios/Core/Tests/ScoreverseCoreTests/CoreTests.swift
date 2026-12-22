import XCTest
@testable import ScoreverseCore

private struct StubInspector: PDFInspecting {
    var result: Result<Int, ScoreImportError> = .success(3)
    func pageCount(of url: URL) throws -> Int { try result.get() }
}

class TemporaryFolderTestCase: XCTestCase {
    var folder: URL!
    var library: URL!

    override func setUpWithError() throws {
        folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        library = folder.appendingPathComponent("Documents")
        try FileManager.default.createDirectory(at: library, withIntermediateDirectories: true)
    }

    override func tearDownWithError() throws {
        try FileManager.default.removeItem(at: folder)
    }

    func makeSource(_ name: String = "Clair de lune.pdf") throws -> URL {
        let url = folder.appendingPathComponent(name)
        try Data("%PDF-1.7 test".utf8).write(to: url)
        return url
    }

    func libraryContents() throws -> [String] {
        try FileManager.default.contentsOfDirectory(atPath: library.path)
    }
}

final class LibraryRepositoryTests: TemporaryFolderTestCase {
    private var repository: LibraryRepository { LibraryRepository(directory: library) }
    private var importer: ScoreImporter { ScoreImporter(directory: library, inspector: StubInspector()) }
    private var index: URL { library.appendingPathComponent(LibraryRepository.indexFileName) }

    func testNewLibraryIsEmpty() throws {
        XCTAssertEqual(try repository.load(), LibraryLoadResult(scores: [], damagedIndexBackup: nil))
    }

    func testScoresSurviveRelaunch() throws {
        var score = try importer.importFile(at: makeSource())
        score.lastOpened = Date(timeIntervalSinceReferenceDate: 1000)
        try repository.save([score])
        XCTAssertEqual(try LibraryRepository(directory: library).load().scores, [score])
    }

    func testLoadsIndexWrittenByOriginalStarter() throws {
        let name = "0F0E0D0C-0B0A-0908-0706-050403020100-Etude.pdf"
        try Data().write(to: library.appendingPathComponent(name))
        let json = """
        [{"id":"11111111-2222-3333-4444-555555555555","title":"Etude","fileName":"\(name)","dateAdded":750000000}]
        """
        try Data(json.utf8).write(to: index)
        let score = try XCTUnwrap(repository.load().scores.first)
        XCTAssertEqual(score.title, "Etude")
        XCTAssertNil(score.pageCount)
    }

    func testDamagedIndexIsKeptAndLibraryRebuiltWithSameIDs() throws {
        let score = try importer.importFile(at: makeSource())
        let garbage = Data("{ not json".utf8)
        try garbage.write(to: index)

        let result = try repository.load()
        XCTAssertEqual(result.scores.map(\.id), [score.id])
        XCTAssertEqual(result.scores.map(\.title), ["Clair de lune"])
        let backup = try XCTUnwrap(result.damagedIndexBackup)
        XCTAssertEqual(try Data(contentsOf: library.appendingPathComponent(backup)), garbage)

        let second = try repository.load()
        XCTAssertNil(second.damagedIndexBackup, "The rebuilt index should load normally next time")
        XCTAssertEqual(second.scores.map(\.id), [score.id])
    }

    func testUnreadableIndexThrowsInsteadOfLookingEmpty() throws {
        try FileManager.default.createDirectory(at: index, withIntermediateDirectories: true)
        XCTAssertThrowsError(try repository.load())
    }

    func testScoresWhosePDFIsGoneAreNotListed() throws {
        let score = try importer.importFile(at: makeSource())
        try repository.save([score])
        try repository.removeFile(for: score)
        XCTAssertEqual(try repository.load().scores, [])
        XCTAssertNoThrow(try repository.removeFile(for: score), "Removing twice is harmless")
    }
}

final class ScoreImporterTests: TemporaryFolderTestCase {
    func testImportCopiesFileAndKeepsOriginal() throws {
        let source = try makeSource()
        let score = try ScoreImporter(directory: library, inspector: StubInspector()).importFile(at: source)
        XCTAssertEqual(score.title, "Clair de lune")
        XCTAssertEqual(score.pageCount, 3)
        XCTAssertEqual(try Data(contentsOf: library.appendingPathComponent(score.fileName)), try Data(contentsOf: source))
    }

    func testSameFileCanBeImportedTwice() throws {
        let source = try makeSource()
        let importer = ScoreImporter(directory: library, inspector: StubInspector())
        XCTAssertNotEqual(try importer.importFile(at: source).fileName, try importer.importFile(at: source).fileName)
        XCTAssertEqual(try libraryContents().count, 2)
    }

    func testRejectedFileLeavesNothingBehind() throws {
        let source = try makeSource()
        let cases: [(StubInspector, ScoreImportError)] = [
            (StubInspector(result: .failure(.notAPDF)), .notAPDF),
            (StubInspector(result: .failure(.passwordProtected)), .passwordProtected),
            (StubInspector(result: .success(0)), .noPages)
        ]
        for (inspector, expected) in cases {
            XCTAssertThrowsError(try ScoreImporter(directory: library, inspector: inspector).importFile(at: source)) {
                XCTAssertEqual($0 as? ScoreImportError, expected)
            }
        }
        XCTAssertEqual(try libraryContents(), [])
    }

    func testVeryLongAccentedTitleCanBeStored() throws {
        let title = String(repeating: "é", count: 120) // 240 bytes
        let score = try ScoreImporter(directory: library, inspector: StubInspector()).importFile(at: makeSource("\(title).pdf"))
        XCTAssertEqual(score.title, title)
        XCTAssertLessThanOrEqual(score.fileName.utf8.count, 255)
    }

    func testFileNameRoundTrip() throws {
        let id = UUID()
        let parsed = try XCTUnwrap(ScoreFileName.parse(ScoreFileName.make(id: id, title: "Op. 9/2: No-turne")))
        XCTAssertEqual(parsed.id, id)
        XCTAssertEqual(parsed.title, "Op. 9-2- No-turne")
        XCTAssertNil(ScoreFileName.parse("random.pdf"))
    }
}

final class AnnotationStoreTests: TemporaryFolderTestCase {
    private var store: AnnotationStore { AnnotationStore(directory: library) }
    private func ink(_ byte: UInt8) -> PageAnnotation {
        PageAnnotation(canvasWidth: 600, canvasHeight: 800, drawing: Data([byte]))
    }

    func testEachPageOfEachScoreIsSeparate() throws {
        let a = UUID(), b = UUID()
        try store.save(ink(1), scoreID: a, pageIndex: 0)
        try store.save(ink(2), scoreID: a, pageIndex: 1)
        try store.save(ink(3), scoreID: b, pageIndex: 0)

        let reopened = AnnotationStore(directory: library)
        XCTAssertEqual(try reopened.load(scoreID: a, pageIndex: 0), ink(1))
        XCTAssertEqual(try reopened.load(scoreID: a, pageIndex: 1), ink(2))
        XCTAssertEqual(try reopened.load(scoreID: b, pageIndex: 0), ink(3))
        XCTAssertNil(try reopened.load(scoreID: b, pageIndex: 1))
    }

    func testSavingNilClearsOnlyThatPage() throws {
        let id = UUID()
        try store.save(ink(1), scoreID: id, pageIndex: 0)
        try store.save(ink(2), scoreID: id, pageIndex: 1)
        try store.save(nil, scoreID: id, pageIndex: 0)
        try store.save(nil, scoreID: id, pageIndex: 7)
        XCTAssertNil(try store.load(scoreID: id, pageIndex: 0))
        XCTAssertEqual(try store.load(scoreID: id, pageIndex: 1), ink(2))
    }

    func testDamagedInkThrowsInsteadOfLookingEmpty() throws {
        let id = UUID()
        try store.save(ink(1), scoreID: id, pageIndex: 0)
        try Data("broken".utf8).write(to: store.fileURL(scoreID: id, pageIndex: 0))
        XCTAssertThrowsError(try store.load(scoreID: id, pageIndex: 0))
    }

    func testRemoveAllAlsoRemovesStarterFormatAndSparesOtherScores() throws {
        let a = UUID(), b = UUID()
        try store.save(ink(1), scoreID: a, pageIndex: 0)
        try store.save(ink(2), scoreID: b, pageIndex: 0)
        let legacy = library.appendingPathComponent("Annotations/\(a.uuidString).drawing")
        try Data([9]).write(to: legacy)
        try store.removeAll(scoreID: a)
        XCTAssertNil(try store.load(scoreID: a, pageIndex: 0))
        XCTAssertFalse(FileManager.default.fileExists(atPath: legacy.path))
        XCTAssertEqual(try store.load(scoreID: b, pageIndex: 0), ink(2))
    }

    func testInkScalesWithPage() {
        XCTAssertEqual(ink(1).scale(toWidth: 1200, height: 400).x, 2)
        XCTAssertEqual(ink(1).scale(toWidth: 1200, height: 400).y, 0.5)
        XCTAssertEqual(ink(1).scale(toWidth: 0, height: 400).x, 1)
    }
}
