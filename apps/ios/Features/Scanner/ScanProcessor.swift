import CoreImage
import ImageIO
import ScoreverseCore
import UIKit
import Vision

/// One photographed page. The photo is never changed; the choices are applied
/// when the page is shown or saved.
struct ScanPage: Identifiable, Hashable, Sendable {
    enum Look: String, CaseIterable, Identifiable, Sendable {
        case clean = "Clean", blackAndWhite = "Black & white", original = "Photo"
        var id: Self { self }
    }

    let id = UUID()
    let photo: URL
    var corners = PageCorners.full
    /// Quarter turns clockwise.
    var turns = 0
    var look = Look.clean
}

/// Turns photos into flat, readable pages. Everything happens on the device.
enum ScanProcessor {
    enum Failure: LocalizedError {
        case unreadable
        var errorDescription: String? { "One of the photos could not be read." }
    }

    /// Enough for about 220 dots per inch on A4.
    static let fullSize = 2600
    private static let context = CIContext()

    /// Reads a photo upright and no larger than needed, without loading all of it.
    static func image(at url: URL, maxSize: Int) throws -> CGImage {
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: maxSize
        ]
        guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
              let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else {
            throw Failure.unreadable
        }
        return image
    }

    /// Finds the sheet of paper in a photo. Without a clear result, the whole photo is used.
    static func corners(in image: CGImage) -> PageCorners {
        let handler = VNImageRequestHandler(cgImage: image)
        let document = VNDetectDocumentSegmentationRequest()
        try? handler.perform([document])
        if let found = document.results?.first, found.confidence > 0.6, let corners = sheet(found, in: image) { return corners }

        let rectangles = VNDetectRectanglesRequest()
        rectangles.minimumSize = 0.4
        rectangles.minimumAspectRatio = 0.4
        rectangles.quadratureTolerance = 25
        rectangles.maximumObservations = 5
        try? handler.perform([rectangles])
        return rectangles.results?.lazy.compactMap { sheet($0, in: image) }.first ?? .full
    }

    private static func sheet(_ found: VNRectangleObservation, in image: CGImage) -> PageCorners? {
        guard let corners = PageCorners(found),
              corners.couldBeSheet(photoWidth: image.width, photoHeight: image.height) else { return nil }
        return corners.inset(by: 0.015)
    }

    static func render(_ page: ScanPage, maxSize: Int = fullSize) throws -> CGImage {
        let photo = try image(at: page.photo, maxSize: maxSize)
        var result = CIImage(cgImage: photo)
        if page.corners != .full {
            // Core Image counts from the bottom left.
            let points = page.corners.points.map {
                CIVector(x: $0.x * Double(photo.width), y: (1 - $0.y) * Double(photo.height))
            }
            result = result.applyingFilter("CIPerspectiveCorrection", parameters: [
                "inputTopLeft": points[0], "inputTopRight": points[1],
                "inputBottomRight": points[2], "inputBottomLeft": points[3]
            ])
            // The outermost line is partly blank. Left in, it would look like very bright
            // paper, and the real paper next to it would turn gray.
            result = result.cropped(to: result.extent.insetBy(dx: 2, dy: 2).integral)
        }
        let orientations: [CGImagePropertyOrientation] = [.up, .right, .down, .left]
        result = result.oriented(orientations[page.turns % 4])
        guard let flat = context.createCGImage(result, from: result.extent.integral) else { throw Failure.unreadable }
        return page.look == .original ? flat : try cleaned(flat, blackAndWhite: page.look == .blackAndWhite)
    }

    private static func cleaned(_ image: CGImage, blackAndWhite: Bool) throws -> CGImage {
        let (width, height) = (image.width, image.height)
        var pixels = [UInt8](repeating: 255, count: width * height)
        func withContext<Result>(_ work: (CGContext) throws -> Result) throws -> Result {
            try pixels.withUnsafeMutableBytes { bytes in
                guard let context = CGContext(
                    data: bytes.baseAddress, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width,
                    space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue
                ) else { throw Failure.unreadable }
                return try work(context)
            }
        }
        try withContext { $0.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height)) }
        PaperCleaner.clean(&pixels, width: width, height: height, blackAndWhite: blackAndWhite)
        PaperCleaner.removeDarkEdges(&pixels, width: width, height: height)
        return try withContext { context in
            guard let result = context.makeImage() else { throw Failure.unreadable }
            return result
        }
    }

    /// Writes the pages as a PDF, one at a time to keep memory use low.
    static func writePDF(_ pages: [ScanPage], to url: URL) throws {
        var failure: Error?
        // As long as A4, whatever the shape of the paper.
        let length = 842.0
        try UIGraphicsPDFRenderer(bounds: CGRect(x: 0, y: 0, width: 595, height: length)).writePDF(to: url) { context in
            for page in pages where failure == nil {
                autoreleasepool {
                    do {
                        let image = try render(page)
                        // As JPEG, a page takes about a tenth of the space.
                        guard let data = UIImage(cgImage: image).jpegData(compressionQuality: 0.7),
                              let compact = UIImage(data: data) else { throw Failure.unreadable }
                        let scale = length / Double(max(image.width, image.height))
                        let bounds = CGRect(x: 0, y: 0, width: Double(image.width) * scale, height: Double(image.height) * scale)
                        context.beginPage(withBounds: bounds, pageInfo: [:])
                        compact.draw(in: bounds)
                    } catch {
                        failure = error
                    }
                }
            }
        }
        if let failure { throw failure }
    }
}

private extension PageCorners {
    /// Vision counts from the bottom left.
    init?(_ found: VNRectangleObservation) {
        func point(_ point: CGPoint) -> Point { Point(x: point.x, y: 1 - point.y) }
        self.init(topLeft: point(found.topLeft), topRight: point(found.topRight),
                  bottomRight: point(found.bottomRight), bottomLeft: point(found.bottomLeft))
    }
}
