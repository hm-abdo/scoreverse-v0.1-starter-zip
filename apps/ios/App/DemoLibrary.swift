#if DEBUG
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
