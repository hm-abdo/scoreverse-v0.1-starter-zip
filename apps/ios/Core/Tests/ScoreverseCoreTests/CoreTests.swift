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

    func testMediaWithNotesAndPageMarks() throws {
        let score = try importer.importFile(at: makeSource())
        let repository = try open()
        try repository.insert(score)
        try FileManager.default.createDirectory(at: repository.mediaDirectory, withIntermediateDirectories: true)
        var take = MediaItem(scoreID: score.id, kind: .recording, title: "Take 1", fileExtension: "caf",
                             dateAdded: Date(timeIntervalSince1970: 9))
        try Data([1]).write(to: repository.fileURL(for: take))
        try repository.save(take)
        take.title = "Best take"
        try repository.save(take)
        let note = MediaNote(time: 2.5, text: "Slower")
        try repository.add(note, mediaID: take.id)
        let map = TimingMap(points: [.init(time: 0, pageIndex: 0), .init(time: 30, pageIndex: 1)])
        try repository.save(map, mediaID: take.id)

        let reopened = try open()
        XCTAssertEqual(try reopened.media(scoreID: score.id), [take])
        XCTAssertEqual(try reopened.notes(mediaID: take.id), [note])
        XCTAssertEqual(try reopened.timingMap(mediaID: take.id), map)
        XCTAssertEqual(try reopened.recoverMedia(), 0)

        try reopened.delete(scoreID: score.id)
        XCTAssertFalse(FileManager.default.fileExists(atPath: reopened.fileURL(for: take).path), "Its file goes too")
        XCTAssertEqual(try reopened.notes(mediaID: take.id), [])
    }

    func testRecordingCutOffByClosingTheAppIsRecovered() throws {
        let score = try importer.importFile(at: makeSource())
        let repository = try open()
        try repository.insert(score)
        try FileManager.default.createDirectory(at: repository.mediaDirectory, withIntermediateDirectories: true)
        let lost = MediaItem(scoreID: score.id, kind: .recording, title: "", fileExtension: "caf")
        let stranger = MediaItem(scoreID: UUID(), kind: .audio, title: "", fileExtension: "mp3")
        for item in [lost, stranger] { try Data([1]).write(to: repository.fileURL(for: item)) }
        try Data([1]).write(to: repository.mediaDirectory.appendingPathComponent("other.part"))
        XCTAssertEqual(try repository.recoverMedia(), 1)
        XCTAssertEqual(try repository.media(scoreID: score.id).map(\.id), [lost.id])
        XCTAssertEqual(try repository.recoverMedia(), 0)
    }

    func testSongs() throws {
        let repository = try open()
        var song = Song(body: "{title: É}\n[C]La 'la'", dateAdded: Date(timeIntervalSince1970: 5))
        try repository.save(song)
        song.transpose = -3
        song.body += "\nmore"
        try repository.save(song)
        XCTAssertEqual(try open().songs(), [song])
        try repository.deleteSong(song.id)
        XCTAssertEqual(try repository.songs(), [])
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

final class ChordTests: TemporaryFolderTestCase {
    func testReadsChordsButNotWords() {
        for name in ["C", "F#m7", "Bbmaj7", "Dsus4", "G/B", "E7#9", "Am7b5", "C6/9", "Bdim", "D(add9)", "Ab+", "F♯m"] {
            XCTAssertNotNil(Chord(name), name)
        }
        for name in ["", "N.C.", "Hello", "Amazing", "Be", "Do", "Coda", "G/", "C/x", "c", "Add"] {
            XCTAssertNil(Chord(name), name)
        }
        XCTAssertEqual(Chord("Bbm7b5/Eb")?.displayText, "B♭m7♭5/E♭")
        XCTAssertEqual(Chord("G/B")?.pitchClasses, [7, 11, 2])
        XCTAssertEqual(Chord("C/D")?.pitchClasses, [0, 4, 7, 2])
    }

    private func transpose(_ chords: String, _ semitones: Int, from key: String?) -> String {
        let transposer = Transposer(semitones: semitones, from: key)
        return chords.split(separator: " ").map { transposer.transpose(String($0)) }.joined(separator: " ")
    }

    func testSpellingFollowsTheKey() {
        XCTAssertEqual(transpose("C F G Am Dm7 G/B", 2, from: "C"), "D G A Bm Em7 A/C#")
        XCTAssertEqual(transpose("C F G Am Em", 3, from: "C"), "Eb Ab Bb Cm Gm")
        XCTAssertEqual(transpose("G C D Em B7", 4, from: "G"), "B E F# G#m D#7")
        XCTAssertEqual(transpose("Am F C G E7", 5, from: "Am"), "Dm Bb F C A7")
        XCTAssertEqual(transpose("D A Bm F#m G", -2, from: "D"), "C G Am Em F")
        XCTAssertEqual(transpose("C N.C. Ab", 1, from: "C"), "Db N.C. A")
        XCTAssertEqual(Transposer(semitones: 3, from: "F#m").key, "Am")
        XCTAssertEqual(Transposer(semitones: 1, from: "A minor").key, "Bb minor")
    }

    func testEveryTranspositionHasTheRightPitchAndReturns() {
        let chords = ["C", "Db", "D#m", "E7", "F", "F#dim", "G/B", "Ab", "Bbm7", "B"]
        for key in ["C", "G", "Eb", "F#m", "Bbm", nil] {
            for semitones in -11...11 {
                let there = Transposer(semitones: semitones, from: key)
                let back = Transposer(semitones: -semitones, from: there.key)
                for name in chords {
                    let moved = there.transpose(name)
                    let expected = ((Chord(name)!.root.pitchClass + semitones) % 12 + 12) % 12
                    XCTAssertEqual(Chord(moved)?.root.pitchClass, expected, "\(name) by \(semitones) gave \(moved)")
                    XCTAssertEqual(Chord(back.transpose(moved))?.pitchClasses?.first, Chord(name)?.pitchClasses?.first)
                }
            }
        }
    }

    func testFamiliarShapesComeFirst() {
        let guitar = ["C": "x32010", "G": "320003", "D": "xx0232", "A": "x02220", "E": "022100", "Am": "x02210",
                      "Em": "022000", "Dm": "xx0231", "F": "133211", "Bm": "x24432", "E7": "020100", "G7": "320001",
                      "C7": "x32310", "A7": "x02020", "B7": "x21202", "D/F#": "200232"]
        for (name, shape) in guitar {
            XCTAssertEqual(FrettedInstrument.guitar.shapes(for: Chord(name)!).first?.text, shape, name)
        }
        for (name, shape) in ["C": "0003", "F": "2010", "Am": "2000", "G": "0232", "A": "2100", "C7": "0001"] {
            XCTAssertEqual(FrettedInstrument.ukulele.shapes(for: Chord(name)!).first?.text, shape, name)
        }
    }

    func testEveryShapeContainsOnlyNotesOfItsChord() {
        for instrument in FrettedInstrument.all {
            for root in ["C", "F#", "Bb"] {
                for suffix in Chord.commonSuffixes {
                    let chord = Chord(root + suffix)!
                    let shapes = instrument.shapes(for: chord)
                    XCTAssertFalse(shapes.isEmpty, "\(instrument.name) \(chord.text)")
                    for shape in shapes {
                        for (string, fret) in zip(instrument.strings, shape.frets) {
                            if let fret { XCTAssertTrue(chord.pitchClasses!.contains((string + fret) % 12), "\(chord.text) \(shape.text)") }
                        }
                    }
                }
            }
        }
    }
}

final class ScoreTabsTests: TemporaryFolderTestCase {
    private let (a, b, c) = (UUID(), UUID(), UUID())

    func testASingleScoreIsReplacedButTabsAreKept() {
        var tabs = ScoreTabs()
        tabs.open(a)
        tabs.setPage(4, for: a)
        tabs.open(b)
        XCTAssertEqual(tabs.tabs.map(\.id), [b])
        tabs.add(a)
        XCTAssertEqual(tabs.selected?.pageIndex, 0, "A closed score starts again at the first page")
        tabs.open(c)
        XCTAssertEqual(tabs.tabs.map(\.id), [b, a, c])
        tabs.setPage(2, for: b)
        tabs.open(b)
        XCTAssertEqual(tabs.tabs.count, 3)
        XCTAssertEqual(tabs.selected?.pageIndex, 2, "An open score continues where it was")
    }

    func testReopeningASingleScoreStartsAtTheFirstPage() {
        var tabs = ScoreTabs()
        tabs.open(a)
        tabs.setPage(4, for: a)
        tabs.open(a)
        XCTAssertEqual(tabs.selected?.pageIndex, 0)
    }

    func testClosingShowsTheNeighbour() {
        var tabs = ScoreTabs()
        [a, b, c].forEach { tabs.add($0) }
        tabs.close(c)
        XCTAssertEqual(tabs.selectedID, b)
        tabs.close(a)
        XCTAssertEqual(tabs.selectedID, b)
        tabs.close(b)
        XCTAssertEqual(tabs.tabs.map(\.id), [b], "The last score stays open")
    }

    func testSavingAndDeletedScores() {
        var tabs = ScoreTabs()
        [a, b].forEach { tabs.add($0) }
        tabs.setPage(3, for: a)
        var restored = ScoreTabs(encoded: tabs.encoded)
        XCTAssertEqual(restored, tabs)
        restored.keepOnly([a])
        XCTAssertEqual(restored.selected?.pageIndex, 3)
        restored.keepOnly([])
        XCTAssertNil(restored.selected)
        XCTAssertEqual(ScoreTabs(encoded: "nonsense"), ScoreTabs())
        XCTAssertEqual(ScoreTabs(encoded: nil), ScoreTabs())
    }
}

final class HeadGestureTests: TemporaryFolderTestCase {
    /// Feeds a detector 15 poses per second, like the camera does.
    private struct Player {
        var detector: HeadGestureDetector
        var time = 0.0
        var events: [HeadGestureDetector.Event] = []

        init(_ gesture: HeadGesture = HeadGesture(axis: .roll, angle: 25)) { detector = HeadGestureDetector(gesture: gesture) }

        mutating func hold(_ seconds: Double, _ pose: (Double) -> HeadPose?) {
            let start = time
            while time < start + seconds {
                if let event = detector.update(pose(time - start), at: time) { events.append(event) }
                time += 1.0 / 15
            }
        }
        mutating func tilt(_ roll: Double, for seconds: Double = 0.6) { hold(seconds) { _ in HeadPose(roll: roll, yaw: 0) } }
    }

    func testTiltsTurnPagesOncePerMovement() {
        var player = Player()
        player.tilt(3, for: 2)
        player.tilt(28, for: 2)
        XCTAssertEqual(player.events, [.next], "Holding the tilt turns only one page")
        player.tilt(3)
        player.tilt(-22)
        player.tilt(3)
        player.tilt(28)
        XCTAssertEqual(player.events, [.next, .previous, .next])
    }

    func testTheOtherDirectionAndTurning() {
        var player = Player(HeadGesture(axis: .yaw, angle: -30))
        player.tilt(0, for: 2)
        player.tilt(40)
        XCTAssertEqual(player.events, [], "Tilting does nothing for someone who turns the head")
        player.tilt(0)
        player.hold(0.6) { _ in HeadPose(roll: 0, yaw: -28) }
        XCTAssertEqual(player.events, [.next])
    }

    func testPlayingDoesNotTurnPages() {
        var player = Player()
        // Half an hour of swaying, with a quick jerk and a wrong measurement every few seconds.
        player.hold(1_800) { time in
            let beat = time.truncatingRemainder(dividingBy: 7)
            if beat < 0.15 { return HeadPose(roll: 30, yaw: 0) }
            return HeadPose(roll: 7 * sin(time * 2.1) + 3 * sin(time * 0.05), yaw: 20 * sin(time * 0.7))
        }
        XCTAssertEqual(player.events, [])
        player.tilt(0, for: 2)
        player.tilt(30)
        XCTAssertEqual(player.events, [.next], "It still works afterwards")
    }

    func testLookingAwayAndANewPosture() {
        var player = Player()
        player.tilt(0, for: 2)
        player.hold(1) { _ in nil }
        player.tilt(30)
        XCTAssertEqual(player.events, [], "Someone coming back tilted turns nothing")
        player.tilt(0, for: 2)
        // Leaning for long becomes the new middle, at the price of one turn.
        player.tilt(18, for: 9)
        XCTAssertEqual(player.events, [.next])
        player.tilt(43)
        XCTAssertEqual(player.events, [.next, .next])
        // After a longer break, the position is learned again.
        player.hold(4) { _ in nil }
        player.tilt(-20, for: 2)
        player.tilt(5)
        XCTAssertEqual(player.events, [.next, .next, .next])
    }

    func testManyTurnsInARowPause() {
        var player = Player()
        player.tilt(0, for: 2)
        for _ in 0..<5 {
            player.tilt(30, for: 0.4)
            player.tilt(0, for: 0.4)
        }
        XCTAssertEqual(player.events, [.next, .next, .next, .next, .tooMany])
    }

    func testSetupLearnsTheMovement() {
        func learn(_ poses: [(Double, HeadPose?)]) -> HeadGestureSetup.Step {
            var setup = HeadGestureSetup(), time = 0.0
            for (seconds, pose) in poses {
                let end = time + seconds
                while time < end {
                    setup.update(pose, at: time)
                    time += 1.0 / 15
                }
            }
            return setup.step
        }
        let rest = HeadPose(roll: 4, yaw: -5)
        XCTAssertEqual(learn([(3, nil)]), .lookAtMusic)
        XCTAssertEqual(learn([(2, rest)]), .moveHead)
        XCTAssertEqual(learn([(2, rest), (1, HeadPose(roll: 14, yaw: -5))]), .moveHead, "Too small")
        XCTAssertEqual(learn([(2, rest), (0.1, HeadPose(roll: 40, yaw: 0)), (1, rest)]), .moveHead, "Too short")
        XCTAssertEqual(learn([(2, rest), (1, HeadPose(roll: -20, yaw: 5))]), .lookBack)
        XCTAssertEqual(
            learn([(2, rest), (0.5, HeadPose(roll: -16, yaw: 5)), (0.5, HeadPose(roll: -26, yaw: 5)), (1, rest)]),
            .done(HeadGesture(axis: .roll, angle: -30))
        )
        XCTAssertEqual(learn([(2, rest), (1, HeadPose(roll: 8, yaw: 25)), (1, rest)]), .done(HeadGesture(axis: .yaw, angle: 30)))
    }

    func testSavingTheMovement() {
        let gesture = HeadGesture(axis: .yaw, angle: -21.5)
        XCTAssertEqual(HeadGesture(encoded: gesture.encoded), gesture)
        for text in [nil, "", "nonsense", "{\"axis\":\"roll\",\"angle\":0}"] as [String?] { XCTAssertNil(HeadGesture(encoded: text)) }
    }
}

final class AutoScrollTests: TemporaryFolderTestCase {
    func testTakesTheChosenTimeAndStopsAtTheEnd() {
        var position = -50.0, time = 0.0
        while position < 950, time < 1_000 {
            position = AutoScroll.next(from: position, top: -50, bottom: 950, duration: 100, elapsed: 0.02)
            time += 0.02
        }
        XCTAssertEqual(time, 100, accuracy: 0.1)
        XCTAssertEqual(position, 950)
    }

    func testTurningOneScreen() {
        func turned(_ position: Double, _ forward: Bool, bottom: Double = 1_000) -> Double {
            AutoScroll.turned(from: position, forward: forward, top: -50, bottom: bottom, visible: 500)
        }
        XCTAssertEqual(turned(-50, true), 350)
        XCTAssertEqual(turned(350, false), -50)
        XCTAssertEqual(turned(900, true), 1_000, "Stops at the end")
        XCTAssertEqual(turned(100, false), -50, "Stops at the start")
        XCTAssertEqual(turned(-50, true, bottom: -60), -50, "A short song does not move")
    }

    func testInterruptionsAndShortSongsDoNotJump() {
        XCTAssertEqual(AutoScroll.next(from: 100, top: 0, bottom: 1_000, duration: 100, elapsed: 60), 105)
        XCTAssertEqual(AutoScroll.next(from: 100, top: 0, bottom: 1_000, duration: 100, elapsed: -1), 100)
        XCTAssertEqual(AutoScroll.next(from: 0, top: 0, bottom: -20, duration: 100, elapsed: 1), 0)
        XCTAssertEqual(AutoScroll.next(from: 7, top: 0, bottom: 100, duration: 0, elapsed: 1), 7)
    }
}

final class SongTests: TemporaryFolderTestCase {
    func testDuration() {
        var song = Song(body: "{title: A}\n{duration: 3:45}\nWords")
        XCTAssertEqual(song.duration, 225)
        song.duration = 65
        XCTAssertEqual(song.body, "{title: A}\n{duration: 1:05}\nWords")
        XCTAssertEqual(song.shownLines.count, 1, "The duration is not part of the words")
        song.duration = nil
        XCTAssertEqual(song.body, "{title: A}\nWords")
        for (text, seconds) in [("268", 268.0), ("1:00:05", 3605), ("0:09", 9)] {
            XCTAssertEqual(Song(body: "{duration: \(text)}").duration, seconds, text)
        }
        for text in ["", "0", "abc", "3:", "-5", "1:2:3:4", "99999999999999999999"] {
            XCTAssertNil(Song(body: "{duration: \(text)}").duration, text)
        }
    }

    private let grace = """
    {title: Amazing Grace}
    {artist: John Newton}
    {key: G}
    # private note
    {start_of_verse: Verse 1}
    A[G]mazing [G7]grace, how [C]sweet the [G]sound
    {end_of_verse}

    {soc}
    I [Em]once was [N.C.]lost [D7]
    {eoc}
    {sot}
    e|--[0]--|
    {eot}
    {x_unknown: kept}
    """

    private func lyrics(_ song: Song) -> [LyricLine] {
        song.shownLines.compactMap { if case .lyrics(let line) = $0.kind { return line } else { return nil } }
    }

    func testReadsSong() {
        let song = Song(body: grace)
        XCTAssertEqual([song.title, song.artist, song.shownKey], ["Amazing Grace", "John Newton", "G"])
        XCTAssertEqual(lyrics(song).first?.text, "Amazing grace, how sweet the sound")
        XCTAssertEqual(lyrics(song).first?.chords.first, .init(offset: 1, name: "G"))
        XCTAssertEqual(song.shownChords.map(\.text), ["G", "G7", "C", "Em", "D7"])
        let kinds = song.shownLines.map(\.kind)
        XCTAssertTrue(kinds.contains(.heading("Verse 1")))
        XCTAssertTrue(kinds.contains(.heading("Chorus")))
        XCTAssertTrue(kinds.contains(.preformatted("e|--[0]--|")))
        XCTAssertEqual(song.shownLines.filter(\.isChorus).count, 2)
    }

    func testEveryLineIsRebuiltExactly() {
        for line in ["", "plain", "[C]", "[C][G]la", "a[C]b[D]", "un[closed", "[C]é🎵[D]x", "[ C ] odd", "[]x", "  [Am] "] {
            XCTAssertEqual(LyricLine(source: line).source, line)
        }
    }

    func testExportChangesChordsOnly() {
        var song = Song(body: grace)
        XCTAssertEqual(song.exportedText, grace)
        song.transpose = 2
        let text = song.exportedText
        XCTAssertTrue(text.contains("{key: A}"))
        XCTAssertTrue(text.contains("A[A]mazing [A7]grace, how [D]sweet the [A]sound"))
        XCTAssertTrue(text.contains("I [F#m]once was [N.C.]lost [E7]"))
        for kept in ["# private note", "e|--[0]--|", "{x_unknown: kept}"] { XCTAssertTrue(text.contains(kept), kept) }
        XCTAssertEqual(Song(body: text, transpose: -2).exportedText, grace)
    }

    func testPlacingChords() {
        var line = LyricLine(source: "[G]Hello wor[C]ld")
        line.setChord("D", at: 6)
        XCTAssertEqual(line.source, "[G]Hello [D]wor[C]ld")
        line.setChord(nil, at: 9)
        line.setChord("Am", at: 0)
        XCTAssertEqual(line.source, "[Am]Hello [D]world")
        XCTAssertEqual(SongText.replacing(line: 1, with: line, in: "x\ny\nz"), "x\n[Am]Hello [D]world\nz")
    }

    func testWordsKeepSplitWordsTogether() {
        let words = LyricLine(source: "A[G]mazing [C]grace [D]").words
        XCTAssertEqual(words.map { $0.map(\.text) }, [["A", "mazing "], ["grace "], [""]])
        XCTAssertEqual(words.map { $0.map(\.chord) }, [[nil, "G"], ["C"], ["D"]])
        XCTAssertEqual(LyricLine(source: "[C][G]").words.flatMap { $0 }.map(\.chord), ["C", "G"])
    }

    func testChangingDetails() {
        var body = "[C]La"
        body = SongText.setting("key", to: "C", in: body)
        body = SongText.setting("title", to: "One\n}", in: body)
        body = SongText.setting("artist", to: "Me", in: body)
        XCTAssertEqual(body, "{title: One )}\n{artist: Me}\n{key: C}\n[C]La")
        body = SongText.setting("artist", to: " ", in: body)
        XCTAssertEqual(body, "{title: One )}\n{key: C}\n[C]La")
    }

    func testImportsChordsWrittenAboveTheWords() {
        let sheet = "[Verse 1]\r\nG       C\r\nHello big world\r\n\r\nAm  F  G\r\nEnd\r\n       D"
        XCTAssertEqual(SongText.imported(sheet, fallbackTitle: "File"), """
        {title: File}
        {comment: Verse 1}
        [G]Hello bi[C]g world

        [Am]End [F]   [G]
               [D]
        """)
        XCTAssertEqual(SongText.imported("{t: Mine}\n[C]x", fallbackTitle: "File"), "{t: Mine}\n[C]x")
        XCTAssertEqual(SongText.imported("Just words", fallbackTitle: "File"), "{title: File}\nJust words")
    }

    func testSearch() {
        let song = Song(body: grace)
        XCTAssertTrue(song.matches("newton SWEET"))
        XCTAssertFalse(song.matches("mozart"))
        XCTAssertTrue(song.matches(""))
    }
}

final class PracticeTests: TemporaryFolderTestCase {
    func testTimingMapFollowsRepeatsAndSeeking() {
        var map = TimingMap()
        XCTAssertNil(map.page(at: 5))
        for (page, time) in [(0, 0.0), (1, 20), (0, 41), (2, 60)] { map.mark(page: page, at: time) }
        XCTAssertEqual([0, 19.9, 20, 40, 41, 100, 25, 0].map { map.page(at: $0) }, [0, 0, 1, 1, 0, 2, 1, 0])
        map.mark(page: 5, at: 20.3)
        XCTAssertEqual(map.points.count, 4, "A mark close to another replaces it")
        XCTAssertEqual(map.page(at: 30), 5)
        map.removeMarks(after: 30)
        XCTAssertEqual(map.points.map(\.pageIndex), [0, 5])
        XCTAssertEqual(TimingMap(points: [.init(time: 9, pageIndex: 3)]).page(at: 0), 3)
    }

    func testLoopIsNeverBackwardsOrTiny() {
        var loop = LoopRange()
        loop.setStart(10)
        XCTAssertNil(loop.range)
        loop.setEnd(20)
        XCTAssertEqual(loop.range, 10...20)
        loop.setEnd(10.2)
        XCTAssertNil(loop.range)
        XCTAssertNil(loop.start)
        loop.setStart(3)
        XCTAssertEqual(loop.range, 3...10.2)
        loop.setStart(12)
        XCTAssertNil(loop.end)
    }

    func testSummary() throws {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = try XCTUnwrap(TimeZone(identifier: "Europe/Paris"))
        func date(_ day: Int, _ hour: Int) -> Date {
            calendar.date(from: DateComponents(year: 2026, month: 3, day: day, hour: hour))!
        }
        let a = UUID(), b = UUID()
        // The clocks change on 29 March; days must still be counted correctly.
        let sessions = [(a, 30, 0, 60.0), (b, 29, 23, 100), (a, 28, 1, 30), (a, 26, 9, 5), (b, 20, 9, 7)]
            .map { PracticeSession(scoreID: $0.0, start: date($0.1, $0.2), seconds: $0.3) }
        let summary = PracticeSummary(sessions: sessions, now: date(30, 12), calendar: calendar)
        XCTAssertEqual([summary.today, summary.lastSevenDays, summary.total], [60, 195, 202])
        XCTAssertEqual(summary.streak, 3)
        XCTAssertEqual(summary.byScore.map(\.scoreID), [b, a])
        XCTAssertEqual(PracticeSummary(sessions: sessions, now: date(31, 8), calendar: calendar).streak, 3)
        XCTAssertEqual(PracticeSummary(sessions: sessions, now: date(1, 8), calendar: calendar).streak, 0)
    }

    func testSessionsAreStored() throws {
        let repository = try LibraryRepository(directory: library)
        let score = try ScoreImporter(directory: library, inspector: StubInspector()).importFile(at: makeSource())
        try repository.insert(score)
        let session = PracticeSession(scoreID: score.id, start: Date(timeIntervalSince1970: 50), seconds: 90)
        try repository.add(session)
        XCTAssertEqual(try repository.practiceSessions(), [session])
        try repository.delete(scoreID: score.id)
        XCTAssertEqual(try repository.practiceSessions(), [])
    }
}

final class ScanningTests: TemporaryFolderTestCase {
    func testCornersCannotFoldOver() throws {
        var corners = PageCorners.full
        corners.move(0, to: .init(x: 0.2, y: -3))
        XCTAssertEqual(corners.points[0], .init(x: 0.2, y: 0))
        XCTAssertEqual(PageCorners.full.inset(by: 0.1).points[2], .init(x: 0.95, y: 0.95))
        let before = corners
        corners.move(0, to: .init(x: 0.9, y: 0.95))
        XCTAssertEqual(corners, before)
        XCTAssertNil(PageCorners(topLeft: .init(x: 1, y: 0), topRight: .init(x: 0, y: 0),
                                 bottomRight: .init(x: 1, y: 1), bottomLeft: .init(x: 0, y: 1)))
    }

    /// Paper whose light falls from 235 to 90 from left to right, with staff lines and a thick black bar.
    private func shadedPage(width: Int, height: Int) -> (pixels: [UInt8], isInk: [Bool]) {
        var pixels: [UInt8] = [], isInk: [Bool] = []
        for y in 0..<height {
            for x in 0..<width {
                let light = 235 - 145 * Double(x) / Double(width)
                let ink = y % 40 < 2 || (100..<112).contains(y) && (150..<300).contains(x)
                pixels.append(UInt8(ink ? light * 0.2 : light))
                isInk.append(ink)
            }
        }
        return (pixels, isInk)
    }

    func testRemovesShadowsAndKeepsInk() {
        for blackAndWhite in [false, true] {
            var (pixels, isInk) = shadedPage(width: 600, height: 800)
            PaperCleaner.clean(&pixels, width: 600, height: 800, blackAndWhite: blackAndWhite)
            let paper = zip(pixels, isInk).filter { !$0.1 }.map(\.0), ink = zip(pixels, isInk).filter(\.1).map(\.0)
            XCTAssertGreaterThan(paper.min()!, 245)
            XCTAssertLessThan(ink.max()!, 10)
        }
    }

    func testRemovesTableAtTheEdgesButNotNotes() {
        let (width, height) = (400, 600)
        var pixels = [UInt8](repeating: 255, count: width * height)
        func fill(_ xs: Range<Int>, _ ys: Range<Int>, _ value: UInt8) {
            for y in ys { for x in xs { pixels[y * width + x] = value } }
        }
        // A slanted strip along the top, a straight one on the left, and a blurred border.
        for x in 0..<width { fill(x..<x + 1, 0..<(1 + x * 12 / width), 0) }
        fill(0..<5, 0..<height, 0)
        fill(5..<7, 0..<height, 190)
        // A note inside the margin, and a staff that runs into the left strip.
        fill(200..<206, 14..<17, 0)
        fill(0..<300, 300..<302, 0)
        PaperCleaner.removeDarkEdges(&pixels, width: width, height: height)
        func dark(_ xs: Range<Int>, _ ys: Range<Int>) -> Int {
            ys.reduce(0) { sum, y in sum + xs.filter { pixels[y * width + $0] < 250 }.count }
        }
        XCTAssertEqual(dark(0..<width, 0..<13), 0)
        XCTAssertEqual(dark(0..<12, 0..<height), 0)
        XCTAssertEqual(dark(200..<206, 14..<17), 18, "The note stays")
        XCTAssertEqual(dark(12..<300, 300..<302), 576, "The staff stays")
    }

    func testRemovesTableBehindABlankOuterLine() {
        // Straightening a photo can leave one blank line around the picture.
        let (width, height) = (400, 600)
        var pixels = [UInt8](repeating: 255, count: width * height)
        for y in 1..<height - 1 {
            for x in 1..<width - 1 where x < 6 || y < 8 || x >= width - 6 || y >= height - 8 { pixels[y * width + x] = 0 }
        }
        PaperCleaner.removeDarkEdges(&pixels, width: width, height: height)
        XCTAssertEqual(pixels.filter { $0 < 250 }.count, 0)
    }

    func testShapesThatCannotBeASheet() throws {
        func corners(_ p: [(Double, Double)]) throws -> PageCorners {
            let p = p.map { PageCorners.Point(x: $0.0, y: $0.1) }
            return try XCTUnwrap(PageCorners(topLeft: p[0], topRight: p[1], bottomRight: p[2], bottomLeft: p[3]))
        }
        // Both as reported by Apple's page detection for the same photo.
        let strip = try corners([(0.007, 0.746), (1, 0.75), (1, 0.996), (0.014, 0.996)])
        XCTAssertFalse(strip.couldBeSheet(photoWidth: 1_200, photoHeight: 1_600))
        let page = try corners([(0.157, 0.101), (0.860, 0.151), (0.930, 0.913), (0.077, 0.882)])
        XCTAssertTrue(page.couldBeSheet(photoWidth: 1_200, photoHeight: 1_600))
        // A page lying sideways, and one seen from a low angle.
        XCTAssertTrue(PageCorners.full.couldBeSheet(photoWidth: 1_600, photoHeight: 1_100))
        XCTAssertTrue(try corners([(0.3, 0.3), (0.7, 0.3), (0.95, 0.7), (0.05, 0.7)]).couldBeSheet(photoWidth: 1_600, photoHeight: 1_200))
    }

    func testShadowNextToTheTableLeavesNoGrayStreak() {
        // The shadow gets darker towards the right, where a strip of table shows.
        let (width, height) = (1_200, 1_600)
        for strip in [8, 25, 60] {
            var pixels = [UInt8](repeating: 0, count: width * height)
            for y in 0..<height {
                for x in 0..<width {
                    pixels[y * width + x] = x >= width - strip ? 45 : UInt8(237 * (1 - 0.5 * Double(x) / Double(width)))
                }
            }
            PaperCleaner.clean(&pixels, width: width, height: height)
            let row = pixels[(800 * width)..<(801 * width)]
            XCTAssertGreaterThan(row.prefix(width - strip).min() ?? 0, 250, "Strip of \(strip)")
        }
    }

    func testUnusualSizes() {
        for (width, height) in [(1, 1), (3, 500), (7, 9), (101, 8)] {
            var pixels = [UInt8](repeating: 180, count: width * height)
            PaperCleaner.clean(&pixels, width: width, height: height)
            XCTAssertEqual(Set(pixels), [255], "\(width) by \(height)")
        }
        var black = [UInt8](repeating: 0, count: 100)
        PaperCleaner.clean(&black, width: 10, height: 10)
        XCTAssertEqual(Set(black), [0])
    }
}

final class BackupTests: TemporaryFolderTestCase {
    private var archive: URL { folder.appendingPathComponent("test.scoreversebackup") }

    private func newFolder() throws -> URL {
        let url = folder.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
        return url
    }

    private func pack(_ repository: LibraryRepository) throws {
        try BackupArchive.write(repository.backupEntries(workFolder: newFolder()), to: archive)
    }

    private func restore(into repository: LibraryRepository) throws -> RestoreSummary {
        let unpacked = try newFolder()
        try BackupArchive.extract(archive, to: unpacked)
        return try repository.merge(unpackedBackup: unpacked)
    }

    /// A library with one of everything.
    private func makeFullLibrary() throws -> (LibraryRepository, ScoreDocument, MediaItem, Setlist) {
        let repository = try LibraryRepository(directory: library)
        let score = try ScoreImporter(directory: library, inspector: StubInspector()).importFile(at: makeSource("L'été.pdf"))
        try repository.insert(score)
        try repository.update(score, collectionIDs: [try repository.createCollection(named: "Recital")])
        try repository.setBookmark(scoreID: score.id, pageIndex: 1, label: "Coda")
        try AnnotationStore(directory: library).save(
            PageAnnotation(canvasWidth: 1, canvasHeight: 2, drawing: Data([7])), scoreID: score.id, pageIndex: 2)
        let setlist = Setlist(name: "Concert", items: [.init(scoreID: score.id)])
        try repository.save(setlist)
        try repository.save(Song(body: "{title: Song}"))
        let item = MediaItem(scoreID: score.id, kind: .audio, title: "Take", fileExtension: "mp3")
        try FileManager.default.createDirectory(at: repository.mediaDirectory, withIntermediateDirectories: true)
        try Data((0..<2_500_000).map { UInt8(truncatingIfNeeded: $0 &* 31) }).write(to: repository.fileURL(for: item))
        try repository.save(item)
        try repository.add(MediaNote(time: 1, text: "Breathe"), mediaID: item.id)
        try repository.save(TimingMap(points: [.init(time: 0, pageIndex: 0), .init(time: 9, pageIndex: 1)]), mediaID: item.id)
        try repository.add(PracticeSession(scoreID: score.id, start: Date(timeIntervalSince1970: 100), seconds: 60))
        return (repository, score, item, setlist)
    }

    func testEverythingComesBackInAnEmptyLibrary() throws {
        let (old, score, item, _) = try makeFullLibrary()
        try pack(old)
        let new = try LibraryRepository(directory: newFolder())
        XCTAssertEqual(try restore(into: new), RestoreSummary(scores: 1, songs: 1, setlists: 1, recordings: 1))
        XCTAssertEqual(try new.scores(), try old.scores())
        XCTAssertEqual(try new.collections(), try old.collections())
        XCTAssertEqual(try new.setlists(), try old.setlists())
        XCTAssertEqual(try new.songs(), try old.songs())
        XCTAssertEqual(try new.bookmarks(scoreID: score.id), try old.bookmarks(scoreID: score.id))
        XCTAssertEqual(try new.media(scoreID: score.id), try old.media(scoreID: score.id))
        XCTAssertEqual(try new.notes(mediaID: item.id), try old.notes(mediaID: item.id))
        XCTAssertEqual(try new.timingMap(mediaID: item.id), try old.timingMap(mediaID: item.id))
        XCTAssertEqual(try new.practiceSessions(), try old.practiceSessions())
        XCTAssertEqual(try Data(contentsOf: new.fileURL(for: score)), try Data(contentsOf: old.fileURL(for: score)))
        XCTAssertEqual(try Data(contentsOf: new.fileURL(for: item)), try Data(contentsOf: old.fileURL(for: item)))
        XCTAssertEqual(try AnnotationStore(directory: new.directory).load(scoreID: score.id, pageIndex: 2)?.drawing, Data([7]))
        XCTAssertEqual(try restore(into: new), RestoreSummary(), "A second time adds nothing")
        XCTAssertEqual(try new.practiceSessions().count, 1)
    }

    /// The sample was written by the web version (apps/web/test/sample/make-web.mjs).
    func testRestoresABackupFromTheWebVersion() throws {
        var web = URL(fileURLWithPath: #filePath)
        for _ in 0..<5 { web.deleteLastPathComponent() }
        try FileManager.default.copyItem(at: web.appendingPathComponent("web/test/web.scoreversebackup"), to: archive)
        let repository = try LibraryRepository(directory: library)
        XCTAssertEqual(try restore(into: repository), RestoreSummary(scores: 2, songs: 1, setlists: 1))
        let scores = try repository.scores()
        let etude = try XCTUnwrap(scores.first { $0.title == "Étude: 1/2" })
        let ipad = try XCTUnwrap(scores.first { $0.title == "From the iPad" })
        XCTAssertEqual(etude.composer, "Chopin")
        XCTAssertEqual(etude.pageCount, 2)
        XCTAssertTrue(etude.isFavorite)
        XCTAssertEqual(etude.dateAdded, Date(timeIntervalSince1970: 1_700_000_000))
        XCTAssertEqual(etude.fileName, "\(etude.id.uuidString)-Étude- 1-2.pdf")
        XCTAssertEqual(try Data(contentsOf: repository.fileURL(for: etude)), Data("%PDF-etude".utf8))
        XCTAssertEqual(try repository.setlists().first?.items.map(\.scoreID), [etude.id, ipad.id, etude.id])
        XCTAssertEqual(try repository.collections().map(\.scoreIDs), [[etude.id]])
        XCTAssertEqual(try repository.bookmarks(scoreID: ipad.id).map(\.label), ["Coda"])
        XCTAssertEqual(try repository.songs().map(\.transpose), [-3])
        XCTAssertEqual(try AnnotationStore(directory: library).load(scoreID: ipad.id, pageIndex: 1)?.drawing, Data([1, 2, 3]))
        XCTAssertEqual(try restore(into: repository), RestoreSummary(), "A second time adds nothing")
    }

    func testInkPicturesAreNotRestored() throws {
        let (old, score, _, _) = try makeFullLibrary()
        let path = LibraryRepository.inkPicturePath(scoreID: score.id, pageIndex: 2)
        XCTAssertEqual(path, "Annotations/\(score.id.uuidString)/page-3.png")
        let entries = try old.backupEntries(workFolder: newFolder()) + [.init(path: path, source: makeSource())]
        try BackupArchive.write(entries, to: archive)
        let new = try LibraryRepository(directory: newFolder())
        _ = try restore(into: new)
        XCTAssertFalse(FileManager.default.fileExists(atPath: new.directory.appendingPathComponent(path).path))
        XCTAssertEqual(AnnotationStore(directory: new.directory).annotatedPages(scoreID: score.id), [2])
    }

    func testNewerWorkIsKept() throws {
        let (repository, original, item, setlist) = try makeFullLibrary()
        try pack(repository)
        var score = original
        score.title = "New title"
        try repository.update(score)
        for bookmark in try repository.bookmarks(scoreID: score.id) { try repository.deleteBookmark(bookmark.id) }
        try repository.save(Setlist(id: setlist.id, name: "Changed", items: []))
        try repository.save(TimingMap(points: [.init(time: 5, pageIndex: 2)]), mediaID: item.id)
        let ink = AnnotationStore(directory: library)
        try ink.save(PageAnnotation(canvasWidth: 1, canvasHeight: 2, drawing: Data([8])), scoreID: score.id, pageIndex: 2)
        try repository.deleteSong(try XCTUnwrap(repository.songs().first).id)

        XCTAssertEqual(try restore(into: repository), RestoreSummary(songs: 1))
        XCTAssertEqual(try repository.scores().map(\.title), ["New title"])
        XCTAssertEqual(try repository.bookmarks(scoreID: score.id), [])
        XCTAssertEqual(try repository.setlists().map(\.name), ["Changed"])
        XCTAssertEqual(try repository.setlists().first?.items, [])
        XCTAssertEqual(try repository.timingMap(mediaID: item.id).points.map(\.time), [5])
        XCTAssertEqual(try ink.load(scoreID: score.id, pageIndex: 2)?.drawing, Data([8]))
    }

    func testMissingPDFIsBroughtBack() throws {
        let (repository, score, _, _) = try makeFullLibrary()
        try pack(repository)
        try repository.removeFile(for: score)
        XCTAssertEqual(try repository.scores(), [])
        _ = try restore(into: repository)
        XCTAssertEqual(try repository.scores().map(\.id), [score.id])
    }

    func testDamagedFilesAreRefused() throws {
        let (old, _, _, _) = try makeFullLibrary()
        try pack(old)
        let good = try Data(contentsOf: archive)
        let new = try LibraryRepository(directory: newFolder())
        var damaged: [Data] = [10, 25, 1000, good.count / 2, good.count - 5, good.count - 1].map { good.prefix($0) }
        for index in [22, 5000, good.count / 2, good.count - 1] {
            var copy = good
            copy[index] ^= 0x10
            damaged.append(copy)
        }
        for data in damaged {
            try data.write(to: archive)
            XCTAssertThrowsError(try restore(into: new)) { XCTAssertTrue($0 is BackupError, "\($0)") }
        }
        try Data("%PDF-1.7".utf8).write(to: archive)
        XCTAssertThrowsError(try restore(into: new)) { XCTAssertEqual($0 as? BackupError, .notABackup) }
        XCTAssertEqual(try new.scores(), [])
    }

    func testCannotWriteOutsideTheLibrary() throws {
        for path in ["../evil", "/evil", "a/../../evil", "a//b", ".", ""] {
            XCTAssertFalse(BackupArchive.isSafe(path), path)
            try BackupArchive.write([.init(path: path, source: makeSource())], to: archive)
            XCTAssertThrowsError(try BackupArchive.extract(archive, to: newFolder()))
        }
        let (old, score, _, _) = try makeFullLibrary()
        try old.database.run("UPDATE scores SET file_name = '../evil.pdf' WHERE id = ?", [.text(score.id.uuidString)])
        try pack(old)
        XCTAssertThrowsError(try restore(into: LibraryRepository(directory: newFolder())))
    }

    func testChecksum() {
        var checksum = CRC32()
        checksum.add(Data("1234".utf8))
        checksum.add(Data("56789".utf8))
        XCTAssertEqual(checksum.value, 0xCBF4_3926)
    }
}
