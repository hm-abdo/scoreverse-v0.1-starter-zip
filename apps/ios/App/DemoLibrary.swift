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
                // Longer than any screen, and short in time, to test scrolling.
                let verses = (1...20).map { "{start_of_verse: Verse \($0)}\n[C]Walking down the [G]road\n[F]Mile after [C]mile\n{end_of_verse}\n" }
                try repository.save(Song(
                    body: "{title: Long Road}\n{duration: 0:20}\n" + verses.joined(separator: "\n") + "\nHome at last"
                ))
            }
        } catch {
            fatalError("Demo library: \(error)")
        }
        return ScoreLibraryStore(directory: folder)
    }

    /// A five minute recording that turns the page at 2 and 4 seconds, and some history.
    private static func addPractice(to scoreID: UUID, in repository: LibraryRepository) throws {
        let item = MediaItem(scoreID: scoreID, kind: .recording, title: "Slow take", fileExtension: "caf")
        try FileManager.default.createDirectory(at: repository.mediaDirectory, withIntermediateDirectories: true)
        try writeTone(seconds: 300, to: repository.fileURL(for: item))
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
    static func writeTone(seconds: Int, to url: URL) throws {
        let file = try AVAudioFile(forWriting: url, settings: SoundRecorder.settings)
        // One second of sound, written as often as needed.
        let count = AVAudioFrameCount(file.processingFormat.sampleRate)
        guard let buffer = AVAudioPCMBuffer(pcmFormat: file.processingFormat, frameCapacity: count),
              let samples = buffer.floatChannelData?[0] else { throw CocoaError(.fileWriteUnknown) }
        buffer.frameLength = count
        for index in 0..<Int(count) { samples[index] = 0.1 * sinf(Float(index % 44_100) * 2 * .pi * 440 / 44_100) }
        for _ in 0..<Int(seconds) { try file.write(from: buffer) }
    }

    /// With `-demoScan`, the scanner starts with a photo, since the simulator has no camera.
    static func scanPhotoIfRequested() -> Data? {
        ProcessInfo.processInfo.arguments.contains("-demoScan") ? photoOfPage().jpegData(compressionQuality: 0.9) : nil
    }

    /// The corners of the paper in `photoOfPage`, from 0 to 1.
    static let photoCorners = [(0.16, 0.10), (0.86, 0.15), (0.93, 0.91), (0.08, 0.88)].map { CGPoint(x: $0.0, y: $0.1) }

    /// Sheet music lying at an angle on a dark table, with a shadow across it.
    static func photoOfPage() -> UIImage {
        let size = CGSize(width: 1500, height: 2000)
        // A place on the paper, from 0 to 1, as a place in the photo.
        func place(_ x: Double, _ y: Double) -> CGPoint {
            func mix(_ a: Double, _ b: Double, _ t: Double) -> Double { a + (b - a) * t }
            let c = photoCorners
            return CGPoint(x: mix(mix(c[0].x, c[1].x, x), mix(c[3].x, c[2].x, x), y) * size.width,
                           y: mix(mix(c[0].y, c[1].y, x), mix(c[3].y, c[2].y, x), y) * size.height)
        }
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        return UIGraphicsImageRenderer(size: size, format: format).image { context in
            UIColor(red: 0.25, green: 0.17, blue: 0.12, alpha: 1).setFill()
            context.fill(CGRect(origin: .zero, size: size))
            let paper = UIBezierPath()
            paper.move(to: place(0, 0))
            for (x, y) in [(1.0, 0.0), (1, 1), (0, 1)] { paper.addLine(to: place(x, y)) }
            paper.close()
            UIColor(white: 0.93, alpha: 1).setFill()
            paper.fill()
            UIColor(white: 0.1, alpha: 1).set()
            for staff in 0..<8 {
                for line in 0..<5 {
                    let y = 0.12 + Double(staff) * 0.105 + Double(line) * 0.009
                    let path = UIBezierPath()
                    path.move(to: place(0.1, y))
                    path.addLine(to: place(0.9, y))
                    path.lineWidth = 3
                    path.stroke()
                }
                for note in 0..<10 {
                    let center = place(0.16 + Double(note) * 0.075, 0.12 + Double(staff) * 0.105 + Double((note * 3 + staff) % 8) * 0.0045)
                    UIBezierPath(ovalIn: CGRect(x: center.x - 11, y: center.y - 8, width: 22, height: 16)).fill()
                }
            }
            // The shadow falls on the paper only, and gets darker towards the right.
            paper.addClip()
            for step in 0..<50 {
                UIColor(white: 0, alpha: 0.5 * Double(step) / 50).setFill()
                context.fill(CGRect(x: Double(step) * 30, y: 0, width: 30, height: 2000), blendMode: .normal)
            }
        }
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
