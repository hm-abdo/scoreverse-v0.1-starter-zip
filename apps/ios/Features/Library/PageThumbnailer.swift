import PDFKit
import SwiftUI

/// Draws small page pictures away from the main thread. It opens its own copy
/// of the document, because PDFKit objects should not be shared between threads.
actor PageThumbnailer {
    private static let cache = NSCache<NSString, UIImage>()
    private let url: URL
    private var document: PDFDocument?

    init(url: URL) {
        self.url = url
    }

    func thumbnail(page index: Int, size: CGSize) -> UIImage? {
        let key = "\(url.lastPathComponent)#\(index)#\(Int(size.width))x\(Int(size.height))" as NSString
        if let cached = Self.cache.object(forKey: key) { return cached }
        // Skip pages that were scrolled past before their turn came.
        guard !Task.isCancelled else { return nil }
        if document == nil { document = PDFDocument(url: url) }
        guard let image = document?.page(at: index)?.thumbnail(of: size, for: .cropBox) else { return nil }
        Self.cache.setObject(image, forKey: key)
        return image
    }
}

struct PageThumbnail: View {
    let thumbnailer: PageThumbnailer
    let pageIndex: Int
    @State private var image: UIImage?

    var body: some View {
        ZStack {
            if let image {
                Image(uiImage: image).resizable().scaledToFit()
            } else {
                Rectangle().fill(.quaternary).aspectRatio(0.71, contentMode: .fit)
            }
        }
        .task {
            image = await thumbnailer.thumbnail(page: pageIndex, size: CGSize(width: 360, height: 500))
        }
    }
}
