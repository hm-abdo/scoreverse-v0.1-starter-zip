import PencilKit
import ScoreverseCore
import UIKit

/// Pictures of the ink for a backup. Only Apple's software can read PencilKit's
/// own format; with these, the web version can show the notes too.
enum InkPictures {
    /// Sharp on a large screen, without needless size.
    private static let longestSide: CGFloat = 2400

    /// One picture for each page with ink. A page whose ink cannot be read is
    /// left out: the backup still holds its original file.
    static func make(for scoreIDs: [UUID], store: AnnotationStore, in folder: URL) throws -> [BackupArchive.Entry] {
        var entries: [BackupArchive.Entry] = []
        for scoreID in scoreIDs {
            for pageIndex in store.annotatedPages(scoreID: scoreID).sorted() {
                try autoreleasepool {
                    guard let annotation = try? store.load(scoreID: scoreID, pageIndex: pageIndex),
                          let data = picture(of: annotation) else { return }
                    let url = folder.appendingPathComponent("\(scoreID.uuidString)-\(pageIndex).png")
                    try data.write(to: url)
                    entries.append(.init(
                        path: LibraryRepository.inkPicturePath(scoreID: scoreID, pageIndex: pageIndex), source: url))
                }
            }
        }
        return entries
    }

    /// The whole page as a PNG, transparent where there is no ink.
    static func picture(of annotation: PageAnnotation) -> Data? {
        let page = CGRect(x: 0, y: 0, width: annotation.canvasWidth, height: annotation.canvasHeight)
        guard page.width >= 1, page.height >= 1, let drawing = try? PKDrawing(data: annotation.drawing) else { return nil }
        var picture: UIImage?
        // As on the page: in dark mode, black ink would otherwise come out white.
        UITraitCollection(userInterfaceStyle: .light).performAsCurrent {
            picture = drawing.image(from: page, scale: min(3, longestSide / max(page.width, page.height)))
        }
        return picture?.pngData()
    }
}
