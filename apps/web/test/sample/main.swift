// Writes ../ipad.scoreversebackup and ../ipad.json with the iPad app's own code. Run on a Mac:
//   python3 makepdf.py <folder>/pdf      (the folder must exist; needs Pillow)
//   swiftc main.swift ../../../ios/Core/Sources/ScoreverseCore/*.swift -lsqlite3 -o /tmp/sample && /tmp/sample <folder>
import Foundation
struct Pages: PDFInspecting { func pageCount(of url: URL) throws -> Int {
    let name = url.lastPathComponent; return name.contains("Prelude") ? 3 : name.contains("Old") ? 1 : 4 } }
let base = URL(fileURLWithPath: CommandLine.arguments[1]), library = base.appendingPathComponent("library")
try FileManager.default.createDirectory(at: library, withIntermediateDirectories: true)
let repository = try LibraryRepository(directory: library)
var ids: [String: UUID] = [:]
for (name, composer, key, favorite) in [("Prelude in C", "J. S. Bach", "C major", true), ("Après un rêve", "Gabriel Fauré", "C minor", false), ("Old waltz", "", "", false)] {
    var score = try ScoreImporter(directory: library, inspector: Pages()).importFile(at: base.appendingPathComponent("pdf/\(name).pdf"))
    score.composer = composer; score.musicalKey = key; score.isFavorite = favorite
    try repository.insert(score); ids[name] = score.id
    if favorite { try repository.update(score, collectionIDs: [try repository.createCollection(named: "Recital")]) }
}
try repository.setBookmark(scoreID: ids["Prelude in C"]!, pageIndex: 1, label: "Coda")
try AnnotationStore(directory: library).save(PageAnnotation(canvasWidth: 600, canvasHeight: 800, drawing: Data([1, 2, 3])), scoreID: ids["Prelude in C"]!, pageIndex: 1)
try repository.save(Setlist(name: "Concert", notes: "Bring the stand", items: [.init(scoreID: ids["Prelude in C"]!), .init(scoreID: ids["Old waltz"]!), .init(scoreID: ids["Prelude in C"]!)]))
let grace = """
{title: Amazing Grace}
{artist: John Newton}
{key: G}
{capo: 2}
{duration: 0:20}
# private note
{start_of_verse: Verse 1}
A[G]mazing [G7]grace, how [C]sweet the [G]sound
That saved a wretch like [D7]me
{end_of_verse}

{soc}
I [Em]once was [N.C.]lost [D7][G/B]
{eoc}
{c: Softly}
{sot}
e|--3--|
{eot}
"""
let song = Song(body: grace, transpose: 2)
try repository.save(song)
let item = MediaItem(scoreID: ids["Prelude in C"]!, kind: .audio, title: "Take", fileExtension: "mp3")
try FileManager.default.createDirectory(at: repository.mediaDirectory, withIntermediateDirectories: true)
try Data(repeating: 9, count: 50_000).write(to: repository.fileURL(for: item)); try repository.save(item)
let work = base.appendingPathComponent("work"); try FileManager.default.createDirectory(at: work, withIntermediateDirectories: true)
let ink = BackupArchive.Entry(path: LibraryRepository.inkPicturePath(scoreID: ids["Prelude in C"]!, pageIndex: 1), source: base.appendingPathComponent("pdf/ink.png"))
try BackupArchive.write(try repository.backupEntries(workFolder: work) + [ink], to: base.appendingPathComponent("ipad.scoreversebackup"))

// What the iPad app shows, for comparison.
func orNull(_ value: String?) -> Any { if let value { return value }; return NSNull() }
func describe(_ song: Song) -> [[String: Any]] {
    song.shownLines.map { line in
        var out: [String: Any] = ["chorus": line.isChorus]
        switch line.kind {
        case .lyrics(let l): out["kind"] = "lyrics"; out["words"] = l.words.map { word in word.map { piece -> [Any] in [orNull(piece.chord), piece.text] } }
        case .heading(let t): out["kind"] = "heading"; out["text"] = t
        case .comment(let t): out["kind"] = "comment"; out["text"] = t
        case .preformatted(let t): out["kind"] = "preformatted"; out["text"] = t
        case .blank: out["kind"] = "blank"
        }
        return out
    }
}
var transposed: [[String: Any]] = []
let chords = ["C", "F#m7/C#", "Bb", "Ebmaj7", "G#dim7", "Cb", "E#", "A6/9", "Dsus4", "N.C.", "Hello", "Abm(maj7)", "B7#5", "F♯m"]
for key in ["C", "G", "F", "Bb", "Eb", "Ab", "Db", "F#", "B", "E", "Am", "F#m", "Cm", "Bbm", "C#m", "D minor", "nonsense", nil] as [String?] {
    for step in -11...11 {
        let t = Transposer(semitones: step, from: key)
        transposed.append(["key": orNull(key), "step": step, "shown": orNull(t.key), "chords": chords.map { t.transpose($0) }])
    }
}
let imported = ["      G        C\nHello my old friend\n[Verse 2]\nJust words\nG  C  D", "{t: X}\nAll [A]good", "Plain words\nonly"].map { ["source": $0, "body": SongText.imported($0, fallbackTitle: "File")] }
let display = (chords + ["Bbb", "Abb5", "b"]).map { [$0, Chord.display($0)] }
let tricky = ["[G][C]Two at once", "end[D]", "a [b", "x[Am]y[F]z end", "  lead [G] gap"].map { body -> [String: Any] in ["body": body, "lines": describe(Song(body: body))] }
let result: [String: Any] = ["chords": chords, "transposed": transposed, "display": display, "imported": imported,
    "song": describe(song), "songKey": orNull(song.shownKey), "songExport": song.exportedText, "tricky": tricky]
try JSONSerialization.data(withJSONObject: result, options: [.sortedKeys]).write(to: base.appendingPathComponent("ipad.json"))
print("ok")
