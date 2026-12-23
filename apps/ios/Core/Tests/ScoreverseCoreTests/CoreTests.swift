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
    private var importer: ScoreImporter { ScoreImporter(directory: library, inspector: StubInspector()) }
    private var database: URL { library.appendingPathComponent(LibraryRepository.databaseFileName) }
    private var v01Index: URL { library.appendingPathComponent(LibraryRepository.v01IndexFileName) }
    private func open() throws -> LibraryRepository { try LibraryRepository(directory: library) }

    private func writeV01Library(_ entries: [(id: UUID, title: String, file: String)]) throws {
        for entry in entries { try Data().write(to: library.appendingPathComponent(entry.file)) }
        let json = entries.map {
            "{\"id\":\"\($0.id)\",\"title\":\"\($0.title)\",\"fileName\":\"\($0.file)\",\"dateAdded\":750000000,\"lastOpened\":760000000}"
        }
        try Data("[\(json.joined(separator: ","))]".utf8).write(to: v01Index)
    }

    func testNewLibraryIsEmpty() throws {
        let repository = try open()
        XCTAssertEqual(try repository.scores(), [])
        XCTAssertNil(repository.damagedIndexBackup)
    }

    func testEveryDetailSurvivesRelaunch() throws {
        var score = try importer.importFile(at: makeSource("L'été; DROP TABLE.pdf"))
        score.dateAdded = Date(timeIntervalSince1970: 1_700_000_000)
        try open().insert(score)
        score.composer = "Fauré"
        score.arranger = "A"
        score.instrument = "Piano"
        score.musicalKey = "F♯ minor"
        score.difficulty = 4
        score.isFavorite = true
        score.lastOpened = Date(timeIntervalSince1970: 1_700_000_500)
        try open().update(score)
        XCTAssertEqual(try open().scores(), [score])
    }

    func testV01LibraryIsMigratedOnceAndKept() throws {
        let entries = [(UUID(), "Etude", "\(UUID())-Etude.pdf"), (UUID(), "Valse", "\(UUID())-Valse.pdf")]
        try writeV01Library(entries.map { (id: $0.0, title: $0.1, file: $0.2) })
        let original = try Data(contentsOf: v01Index)

        let first = try open()
        let scores = try first.scores()
        XCTAssertEqual(Set(scores.map(\.id)), Set(entries.map(\.0)), "Ids must not change: ink is filed under them")
        XCTAssertEqual(scores.first?.dateAdded, Date(timeIntervalSinceReferenceDate: 750_000_000))
        XCTAssertEqual(scores.first?.lastOpened, Date(timeIntervalSinceReferenceDate: 760_000_000))
        XCTAssertEqual(try Data(contentsOf: v01Index), original)

        try first.delete(scoreID: entries[0].0)
        XCTAssertEqual(try open().scores().map(\.title), ["Valse"], "Deleted scores must not come back")
    }

    func testInterruptedMigrationCanBeRepeated() throws {
        // A folder in place of the index makes reading it fail half-way through.
        try FileManager.default.createDirectory(at: v01Index, withIntermediateDirectories: true)
        XCTAssertThrowsError(try open())
        try FileManager.default.removeItem(at: v01Index)
        try writeV01Library([(id: UUID(), title: "Etude", file: "\(UUID())-Etude.pdf")])
        XCTAssertEqual(try open().scores().map(\.title), ["Etude"])
    }

    func testDamagedV01IndexIsRebuiltFromPDFs() throws {
        let score = try importer.importFile(at: makeSource())
        try Data("{ not json".utf8).write(to: v01Index)
        let repository = try open()
        XCTAssertEqual(try repository.scores().map(\.id), [score.id])
        XCTAssertNotNil(repository.damagedIndexBackup)
        XCTAssertNil(try open().damagedIndexBackup, "Reported once only")
    }

    func testDamagedDatabaseIsKeptAndRebuiltWithSameIDs() throws {
        let old = UUID()
        try writeV01Library([(id: old, title: "Etude", file: "\(UUID())-Etude.pdf")])
        let new = try importer.importFile(at: makeSource())
        try open().insert(new)
        let garbage = Data(repeating: 0x41, count: 8192)
        try garbage.write(to: database)

        let repository = try open()
        XCTAssertEqual(Set(try repository.scores().map(\.id)), [old, new.id])
        let backup = try XCTUnwrap(repository.damagedIndexBackup)
        XCTAssertEqual(try Data(contentsOf: library.appendingPathComponent(backup)), garbage)
        XCTAssertNil(try open().damagedIndexBackup)
    }

    func testDatabaseFromNewerVersionIsLeftAlone() throws {
        _ = try open()
        try SQLiteConnection(path: database.path).execute("PRAGMA user_version = 99")
        let before = try Data(contentsOf: database)
        XCTAssertThrowsError(try open()) { XCTAssertEqual($0 as? LibraryError, .madeByNewerVersion) }
        XCTAssertEqual(try Data(contentsOf: database), before)
    }

    func testScoreIsHiddenWhileItsFileIsMissing() throws {
        let score = try importer.importFile(at: makeSource())
        let repository = try open()
        try repository.insert(score)
        let contents = try Data(contentsOf: repository.fileURL(for: score))
        try repository.removeFile(for: score)
        XCTAssertNoThrow(try repository.removeFile(for: score), "Removing twice is harmless")
        XCTAssertEqual(try repository.scores(), [])
        try contents.write(to: repository.fileURL(for: score))
        XCTAssertEqual(try repository.scores().map(\.id), [score.id])
    }

    func testCollections() throws {
        let a = try importer.importFile(at: makeSource()), b = try importer.importFile(at: makeSource())
        let repository = try open()
        try repository.insert(a)
        try repository.insert(b)
        let recital = try repository.createCollection(named: "Recital")
        let jazz = try repository.createCollection(named: "Jazz")
        try repository.update(a, collectionIDs: [recital, jazz])
        try repository.update(b, collectionIDs: [recital])
        XCTAssertEqual(try repository.collections().map(\.name), ["Jazz", "Recital"])
        XCTAssertEqual(try repository.collections().last?.scoreIDs, [a.id, b.id])

        try repository.update(a, collectionIDs: [jazz])
        try repository.delete(scoreID: b.id)
        try repository.renameCollection(recital, to: "Concert")
        XCTAssertEqual(try open().collections().first { $0.id == recital },
                       ScoreCollection(id: recital, name: "Concert", scoreIDs: []))
        try repository.deleteCollection(jazz)
        XCTAssertEqual(try repository.scores().map(\.id), [a.id], "Deleting a collection keeps its scores")
    }

    func testV02DatabaseGainsSetlistsAndKeepsItsData() throws {
        let score = try importer.importFile(at: makeSource())
        let old = try SQLiteConnection(path: database.path)
        try old.execute(LibraryRepository.schema[0])
        try old.run("INSERT INTO scores (id, title, file_name, date_added) VALUES (?, 'Etude', ?, 5)",
                    [.text(score.id.uuidString), .text(score.fileName)])
        try old.execute("PRAGMA user_version = 1")

        let repository = try open()
        XCTAssertEqual(try repository.scores().map(\.title), ["Etude"])
        XCTAssertEqual(try repository.setlists(), [])
    }

    func testSetlists() throws {
        let a = try importer.importFile(at: makeSource()), b = try importer.importFile(at: makeSource())
        let repository = try open()
        try repository.insert(a)
        try repository.insert(b)
        var concert = Setlist(name: "Concert", notes: "Bow twice",
                              items: [a, b, a].map { Setlist.Item(scoreID: $0.id) })
        try repository.save(concert)
        XCTAssertEqual(try open().setlists(), [concert])

        concert.items.reverse()
        concert.items.removeFirst()
        concert.name = "Encore"
        try repository.save(concert)
        XCTAssertEqual(try open().setlists(), [concert])

        let copy = concert.copy(named: "Encore 2")
        try repository.save(copy)
        try repository.delete(scoreID: a.id)
        XCTAssertEqual(try repository.setlists().map { $0.items.map(\.scoreID) }, [[b.id], [b.id]])
        try repository.deleteSetlist(concert.id)
        XCTAssertEqual(try repository.setlists().map(\.name), ["Encore 2"])
    }

    func testFailedDetailsUpdateChangesNothing() throws {
        var score = try importer.importFile(at: makeSource())
        let repository = try open()
        try repository.insert(score)
        score.title = "Changed"
        XCTAssertThrowsError(try repository.update(score, collectionIDs: [UUID()]), "Unknown collection")
        XCTAssertEqual(try repository.scores().map(\.title), ["Clair de lune"])
    }

    func testBookmarks() throws {
        let score = try importer.importFile(at: makeSource())
        let repository = try open()
        try repository.insert(score)
        try repository.setBookmark(scoreID: score.id, pageIndex: 2, label: "Coda")
        try repository.setBookmark(scoreID: score.id, pageIndex: 0, label: "Intro")
        try repository.setBookmark(scoreID: score.id, pageIndex: 2, label: "Finale")
        let bookmarks = try open().bookmarks(scoreID: score.id)
        XCTAssertEqual(bookmarks.map(\.label), ["Intro", "Finale"])
        try repository.deleteBookmark(bookmarks[0].id)
        XCTAssertEqual(try repository.bookmarks(scoreID: score.id).map(\.pageIndex), [2])
        try repository.delete(scoreID: score.id)
        XCTAssertEqual(try repository.bookmarks(scoreID: score.id), [])
    }
}

final class LibraryQueryTests: TemporaryFolderTestCase {
    private func score(_ title: String, _ composer: String = "", added: Double = 0) -> ScoreDocument {
        var score = ScoreDocument(title: title, fileName: title, dateAdded: Date(timeIntervalSince1970: added))
        score.composer = composer
        return score
    }

    func testSearchIgnoresCaseAccentsAndWordOrder() {
        let scores = [score("Après un rêve", "Gabriel Fauré"), score("Requiem", "Mozart")]
        var query = LibraryQuery()
        query.text = " FAURE  reve "
        XCTAssertEqual(query.apply(to: scores, collections: []).map(\.title), ["Après un rêve"])
        query.text = "mozart faure"
        XCTAssertEqual(query.apply(to: scores, collections: []), [])
    }

    func testScopes() {
        var a = score("A")
        a.isFavorite = true
        let b = score("B")
        let group = ScoreCollection(id: UUID(), name: "G", scoreIDs: [b.id])
        var query = LibraryQuery()
        query.scope = .favorites
        XCTAssertEqual(query.apply(to: [a, b], collections: [group]), [a])
        query.scope = .collection(group.id)
        XCTAssertEqual(query.apply(to: [a, b], collections: [group]), [b])
        query.scope = .collection(UUID())
        XCTAssertEqual(query.apply(to: [a, b], collections: [group]), [])
    }

    func testSorting() {
        var opened = score("b", added: 1)
        opened.lastOpened = Date(timeIntervalSince1970: 50)
        let scores = [opened, score("É", "Bach", added: 3), score("a", "Ärt", added: 2)]
        func titles(_ sort: LibraryQuery.Sort) -> [String] {
            var query = LibraryQuery()
            query.sort = sort
            return query.apply(to: scores, collections: []).map(\.title)
        }
        XCTAssertEqual(titles(.dateAdded), ["É", "a", "b"])
        XCTAssertEqual(titles(.lastOpened), ["b", "a", "É"])
        XCTAssertEqual(titles(.title), ["a", "b", "É"])
        XCTAssertEqual(titles(.composer), ["a", "É", "b"])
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
        XCTAssertEqual(reopened.annotatedPages(scoreID: a), [0, 1])
        XCTAssertEqual(reopened.annotatedPages(scoreID: UUID()), [])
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

final class PedalMappingTests: TemporaryFolderTestCase {
    func testChangesSurviveSaving() {
        var mapping = PedalMapping.standard
        mapping[.pageDown] = .nextScore
        mapping[.space] = nil
        XCTAssertEqual(PedalMapping(encoded: mapping.encoded), mapping)
        for key in PedalKey.allCases { mapping[key] = nil }
        XCTAssertEqual(PedalMapping(encoded: mapping.encoded), mapping, "All keys off is a valid choice")
    }

    func testUnreadableSettingFallsBackToStandard() {
        XCTAssertEqual(PedalMapping(encoded: nil), .standard)
        XCTAssertEqual(PedalMapping(encoded: "nonsense"), .standard)
    }
}

final class MetronomeTests: TemporaryFolderTestCase {
    private let rate = 8000.0

    /// Sample positions where a click starts, and how loud each one is.
    private func clicks(_ renderer: inout MetronomeRenderer, seconds: Double) -> [(at: Int, level: Float)] {
        var found: [(at: Int, level: Float)] = []
        var buffer = [Float](repeating: 0, count: 512)
        var previous: Float = 0
        for start in stride(from: 0, to: Int(seconds * rate), by: buffer.count) {
            buffer.withUnsafeMutableBufferPointer { renderer.render(into: $0) }
            for (offset, sample) in buffer.enumerated() {
                if previous == 0, sample != 0 { found.append((start + offset, sample)) }
                previous = sample
            }
        }
        return found
    }

    func testBeatsStayWithinOneMillisecondForTenMinutes() {
        for tempo in [40.0, 120, 240, 133.7] {
            var settings = MetronomeSettings()
            settings.tempo = tempo
            var renderer = MetronomeRenderer(sampleRate: rate, settings: settings)
            let found = clicks(&renderer, seconds: 600)
            XCTAssertEqual(Double(found.count), 10 * tempo, accuracy: 1.5)
            let worst = found.enumerated().map { abs(Double($1.at) / rate - Double($0) * 60 / tempo) }.max() ?? 1
            XCTAssertLessThan(worst, 0.001, "at \(tempo) BPM")
        }
    }

    func testAccentsAndSubdivisions() {
        var settings = MetronomeSettings()
        settings.signature = TimeSignature(beats: 3, unit: 4)
        settings.subdivision = 2
        settings.cycleAccent(ofBeat: 1) // normal to silent
        var renderer = MetronomeRenderer(sampleRate: rate, settings: settings)
        let levels = clicks(&renderer, seconds: 2).prefix(4).map(\.level)
        XCTAssertEqual(levels, [0.9, 0.25, 0.6, 0.25], "Beat 2 is silent, with its subdivision")
        XCTAssertEqual(TimeSignature(beats: 6, unit: 8).defaultAccents.filter { $0 == .strong }.count, 2)
        XCTAssertEqual(TimeSignature(beats: 3, unit: 8).defaultAccents.filter { $0 == .strong }.count, 1)
    }

    func testTempoChangeWhilePlayingKeepsThePlaceInTheBeat() {
        var settings = MetronomeSettings()
        settings.tempo = 60
        var renderer = MetronomeRenderer(sampleRate: rate, settings: settings)
        XCTAssertEqual(clicks(&renderer, seconds: 0.5).count, 1) // renders 4096 samples: 0.512 s
        settings.tempo = 120
        renderer.update(settings)
        let found = clicks(&renderer, seconds: 1)
        XCTAssertEqual(found.first.map { Double($0.at) } ?? 0, 0.488 / 2 * rate, accuracy: 2)
    }

    func testChangingSubdivisionContinuesOnTheNextBeat() {
        var settings = MetronomeSettings()
        settings.tempo = 60
        settings.subdivision = 4
        var renderer = MetronomeRenderer(sampleRate: rate, settings: settings)
        // 3584 samples, 0.448 s: between two clicks, so none is still sounding.
        _ = clicks(&renderer, seconds: 0.4)
        settings.subdivision = 1
        renderer.update(settings)
        let found = clicks(&renderer, seconds: 1)
        XCTAssertEqual(found.first.map { Double($0.at) } ?? 0, 0.552 * rate, accuracy: 2)
        XCTAssertEqual(found.first?.level, 0.6, "Beat 2, so not accented")
    }

    func testTapTempo() {
        var taps = TapTempo()
        XCTAssertNil(taps.tap(at: 10))
        XCTAssertEqual(taps.tap(at: 10.5) ?? 0, 120, accuracy: 0.01)
        XCTAssertEqual(taps.tap(at: 11.02) ?? 0, 117.6, accuracy: 0.1)
        XCTAssertNil(taps.tap(at: 20), "A long pause starts again")
    }

    func testTempoLimits() {
        var settings = MetronomeSettings()
        settings.tempo = 5000
        XCTAssertEqual(settings.tempo, 300)
    }
}

final class TunerTests: TemporaryFolderTestCase {
    private let detector = PitchDetector(sampleRate: 48000)

    /// An instrument-like tone: a fundamental with weaker overtones.
    private func tone(_ frequency: Double, overtones: [Double] = [1, 0.6, 0.4, 0.2], level: Double = 0.2) -> [Float] {
        (0..<PitchDetector.windowSize).map { index in
            let phase = 2 * Double.pi * frequency * Double(index) / 48000
            return Float(level * overtones.enumerated().reduce(0) { $0 + $1.element * sin(phase * Double($1.offset + 1) + 0.7) })
        }
    }

    func testWithinTwoCentsAcrossTheRange() {
        for midi in stride(from: 33, through: 93, by: 5) { // 55 Hz to 1760 Hz
            let frequency = 440 * pow(2, (Double(midi) - 69 + 0.13) / 12)
            for overtones in [[1], [1, 0.6, 0.4, 0.2], [0.3, 1, 0.5]] {
                guard let found = detector.frequency(in: tone(frequency, overtones: overtones)) else {
                    XCTFail("\(frequency) Hz not detected with \(overtones)")
                    continue
                }
                XCTAssertLessThan(abs(1200 * log2(found / frequency)), 2, "\(frequency) Hz read as \(found)")
            }
        }
    }

    func testSilenceAndNoiseGiveNoReading() {
        XCTAssertNil(detector.frequency(in: [Float](repeating: 0, count: PitchDetector.windowSize)))
        XCTAssertNil(detector.frequency(in: tone(440, level: 0.0003)))
        var seed: UInt64 = 1
        for _ in 0..<20 {
            let noise = (0..<PitchDetector.windowSize).map { _ -> Float in
                seed = seed &* 6364136223846793005 &+ 1442695040888963407
                return Float(seed >> 40) / Float(1 << 24) - 0.5
            }
            XCTAssertNil(detector.frequency(in: noise))
        }
    }

    func testNoteNames() {
        let a = NoteReading(frequency: 440)
        XCTAssertEqual(a.name + String(a.octave), "A4")
        XCTAssertEqual(a.cents, 0, accuracy: 0.001)
        XCTAssertEqual(NoteReading(frequency: 442, referencePitch: 442).cents, 0, accuracy: 0.001)
        let flat = NoteReading(frequency: 260)
        XCTAssertEqual(flat.name + String(flat.octave), "C4")
        XCTAssertEqual(flat.cents, -10.8, accuracy: 0.1)
        let string = NoteReading(frequency: 100, targets: [40, 45, 50])
        XCTAssertEqual(string.midi, 45, "Nearest string, even when more than a semitone away")
    }
}
