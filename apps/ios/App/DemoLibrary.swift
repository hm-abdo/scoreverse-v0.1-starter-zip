#if DEBUG
import AVFoundation
import ScoreverseCore
import UIKit

/// A throwaway library with generated scores, for UI tests. Development builds only.
/// `-demoLibrary` opens it; adding `-resetDemoLibrary` recreates it first.
@MainActor
enum DemoLibrary {
    static func makeIfRequested() -> ScoreLibraryStore? {
        let arguments = ProcessInfo.processInfo.arguments
        guard arguments.contains("-demoLibrary") else { return nil }
        let folder = URL.applicationSupportDirectory.appending(path: "DemoLibrary")
        do {
            if arguments.contains("-resetDemoLibrary") {
                try? FileManager.default.removeItem(at: folder)
                try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
                let repository = try LibraryRepository(directory: folder)
                for (title, composer, pages) in [("Prelude in C", "J. S. Bach", 3), ("Après un rêve", "Gabriel Fauré", 12)] {
                    let source = folder.appending(path: "\(title).pdf")
                    try writeScore(title: title, pages: pages, to: source)
                    var score = try ScoreImporter(directory: folder, inspector: PDFKitInspector()).importFile(at: source)
                    score.composer = composer
                    try repository.insert(score)
                    if pages == 3 { try addPractice(to: score.id, in: repository) }
                    try FileManager.default.removeItem(at: source)
                }
                try repository.save(Song(body: """
                {title: Amazing Grace}
                {artist: John Newton}
                {key: G}
                {start_of_verse: Verse 1}
                A[G]mazing [G7]grace, how [C]sweet the [G]sound
                That saved a wretch like [D7]me
                I [G]once was [G7]lost, but [C]now am [G]found
                Was [Em]blind, but [D7]now I [G]see
                {end_of_verse}

                {start_of_verse: Verse 2}
                'Twas [G]grace that [G7]taught my [C]heart to [G]fear
                And grace my fears re[D7]lieved
                {end_of_verse}
                """))
            }
        } catch {
            fatalError("Demo library: \(error)")
        }
        return ScoreLibraryStore(directory: folder)
    }

    /// A 20 second recording that turns the page at 2 and 4 seconds, and some history.
    private static func addPractice(to scoreID: UUID, in repository: LibraryRepository) throws {
        let item = MediaItem(scoreID: scoreID, kind: .recording, title: "Slow take", fileExtension: "caf")
        try FileManager.default.createDirectory(at: repository.mediaDirectory, withIntermediateDirectories: true)
        try writeTone(seconds: 20, to: repository.fileURL(for: item))
        try repository.save(item)
        try repository.save(
            TimingMap(points: [.init(time: 0, pageIndex: 0), .init(time: 2, pageIndex: 1), .init(time: 4, pageIndex: 2)]),
            mediaID: item.id
        )
        for (daysAgo, minutes) in [(0.0, 25.0), (1, 40), (2, 15)] {
            try repository.add(PracticeSession(
                scoreID: scoreID, start: Date().addingTimeInterval(-daysAgo * 86_400), seconds: minutes * 60
            ))
        }
    }

    /// In the same format as the app's own recordings.
    static func writeTone(seconds: Double, to url: URL) throws {
        let file = try AVAudioFile(forWriting: url, settings: SoundRecorder.settings)
        let count = AVAudioFrameCount(seconds * file.processingFormat.sampleRate)
        guard let buffer = AVAudioPCMBuffer(pcmFormat: file.processingFormat, frameCapacity: count),
              let samples = buffer.floatChannelData?[0] else { throw CocoaError(.fileWriteUnknown) }
        buffer.frameLength = count
        for index in 0..<Int(count) { samples[index] = 0.1 * sinf(Float(index % 44_100) * 2 * .pi * 440 / 44_100) }
        try file.write(from: buffer)
    }

    private static func writeScore(title: String, pages: Int, to url: URL) throws {
        let page = CGRect(x: 0, y: 0, width: 595, height: 842)
        try UIGraphicsPDFRenderer(bounds: page).writePDF(to: url) { context in
            for number in 1...pages {
                context.beginPage()
                ("\(title), page \(number)" as NSString)
                    .draw(at: CGPoint(x: 60, y: 40), withAttributes: [.font: UIFont.boldSystemFont(ofSize: 20)])
                for staff in 0..<8 {
                    for line in 0..<5 {
                        let y = CGFloat(110 + staff * 88 + line * 8)
                        context.fill(CGRect(x: 60, y: y, width: 475, height: 0.7))
                    }
                }
            }
        }
    }
}
#endif
