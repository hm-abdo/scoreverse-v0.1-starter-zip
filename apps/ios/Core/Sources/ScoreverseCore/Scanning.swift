import Foundation

/// The four corners of a sheet of paper in a photo, from 0 to 1, with the
/// origin at the top left.
public struct PageCorners: Equatable, Hashable, Sendable {
    public struct Point: Equatable, Hashable, Sendable {
        public var x: Double
        public var y: Double

        public init(x: Double, y: Double) {
            self.x = x
            self.y = y
        }
    }

    /// Top left, top right, bottom right, bottom left.
    public private(set) var points: [Point]

    /// The whole photo.
    public static let full = PageCorners(unchecked: [
        Point(x: 0, y: 0), Point(x: 1, y: 0), Point(x: 1, y: 1), Point(x: 0, y: 1)
    ])

    private init(unchecked points: [Point]) {
        self.points = points
    }

    /// Nil unless the corners go clockwise around a usable shape.
    public init?(topLeft: Point, topRight: Point, bottomRight: Point, bottomLeft: Point) {
        points = [topLeft, topRight, bottomRight, bottomLeft].map(Self.clamped)
        guard isUsable else { return nil }
    }

    /// Moves one corner, unless that would fold the page over itself.
    public mutating func move(_ index: Int, to point: Point) {
        var moved = self
        moved.points[index] = Self.clamped(point)
        if moved.isUsable { self = moved }
    }

    /// False for shapes no sheet of paper has, even photographed at an angle, such
    /// as a wide strip. Page detection sometimes reports those with great confidence.
    public func couldBeSheet(photoWidth: Int, photoHeight: Int) -> Bool {
        func length(_ a: Point, _ b: Point) -> Double {
            let (x, y) = ((a.x - b.x) * Double(photoWidth), (a.y - b.y) * Double(photoHeight))
            return (x * x + y * y).squareRoot()
        }
        let across = length(points[0], points[1]) + length(points[3], points[2])
        let down = length(points[0], points[3]) + length(points[1], points[2])
        // Sheet music is up to about 1.5 times as long as wide; the angle can add to that.
        return min(across, down) > 0 && max(across, down) / min(across, down) < 2.4
    }

    /// Slightly smaller, so that no line of the table remains along the edges.
    public func inset(by part: Double) -> PageCorners {
        let center = Point(x: points.map(\.x).reduce(0, +) / 4, y: points.map(\.y).reduce(0, +) / 4)
        return PageCorners(unchecked: points.map {
            Point(x: $0.x + (center.x - $0.x) * part, y: $0.y + (center.y - $0.y) * part)
        })
    }

    private static func clamped(_ point: Point) -> Point {
        Point(x: min(1, max(0, point.x)), y: min(1, max(0, point.y)))
    }

    /// Every corner must turn the same way, and not be almost flat.
    private var isUsable: Bool {
        (0..<4).allSatisfy { index in
            let (a, b, c) = (points[index], points[(index + 1) % 4], points[(index + 2) % 4])
            return (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) > 0.005
        }
    }
}

/// Turns a photo of paper into black notes on white, removing shadows and
/// uneven light. Works on one byte per pixel, 0 for black.
public enum PaperCleaner {
    public static func clean(_ pixels: inout [UInt8], width: Int, height: Int, blackAndWhite: Bool = false) {
        guard width > 0, height > 0, pixels.count == width * height else { return }
        let size = max(8, max(width, height) / 50)
        let columns = (width + size - 1) / size, rows = (height + size - 1) / size
        let paper = paperBrightness(pixels, width: width, height: height, size: size, columns: columns, rows: rows)

        // How bright a pixel is compared with the paper around it: below the first
        // number it is ink, above the second it is paper.
        let black: Float = blackAndWhite ? 0.68 : 0.35
        let white: Float = blackAndWhite ? 0.72 : 0.88
        let scale = 255 / (white - black)
        // Where each pixel lies between the centres of two blocks.
        func position(_ index: Int, count: Int) -> (Int, Int, Float) {
            let place = max(0, (Float(index) + 0.5) / Float(size) - 0.5)
            let first = min(Int(place), count - 1)
            return (first, min(first + 1, count - 1), min(1, place - Float(first)))
        }
        let across = (0..<width).map { position($0, count: columns) }
        pixels.withUnsafeMutableBufferPointer { pixels in
            paper.withUnsafeBufferPointer { paper in
                across.withUnsafeBufferPointer { across in
                    var line = [Float](repeating: 0, count: columns)
                    for y in 0..<height {
                        let (top, bottom, down) = position(y, count: rows)
                        for column in 0..<columns {
                            let (a, b) = (paper[top * columns + column], paper[bottom * columns + column])
                            line[column] = a + (b - a) * down
                        }
                        line.withUnsafeBufferPointer { line in
                            for x in 0..<width {
                                let (left, right, along) = across[x]
                                let light = line[left] + (line[right] - line[left]) * along
                                let value = (Float(pixels[y * width + x]) / light - black) * scale
                                pixels[y * width + x] = UInt8(max(0, min(255, value)))
                            }
                        }
                    }
                }
            }
        }
    }

    /// Whitens dark strips along the edges, where the table shows beside the
    /// paper. Only dark areas that touch the edge are removed, and only close to
    /// it, so notes near the margin stay.
    public static func removeDarkEdges(_ pixels: inout [UInt8], width: Int, height: Int) {
        guard width > 0, height > 0, pixels.count == width * height else { return }
        let (bandX, bandY) = (max(1, width * 3 / 100), max(1, height * 3 / 100))
        var waiting: [Int] = []
        func visit(_ x: Int, _ y: Int) {
            guard x >= 0, y >= 0, x < width, y < height,
                  x < bandX || x >= width - bandX || y < bandY || y >= height - bandY else { return }
            let index = y * width + x
            // Light gray too: the border between table and paper is blurred.
            guard pixels[index] < 225 else { return }
            pixels[index] = 255
            waiting.append(index)
        }
        // Start a few pixels deep, because the outermost line can be blank.
        for depth in 0..<min(4, width, height) {
            for x in 0..<width { visit(x, depth); visit(x, height - 1 - depth) }
            for y in 0..<height { visit(depth, y); visit(width - 1 - depth, y) }
        }
        while let index = waiting.popLast() {
            let (x, y) = (index % width, index / width)
            visit(x - 1, y); visit(x + 1, y); visit(x, y - 1); visit(x, y + 1)
        }
    }

    /// The brightness of the paper itself in each block. Ink covers little of a
    /// block, so its brighter pixels show the paper.
    private static func paperBrightness(
        _ pixels: [UInt8], width: Int, height: Int, size: Int, columns: Int, rows: Int
    ) -> [Float] {
        var blocks = [Float](repeating: 0, count: columns * rows)
        for row in 0..<rows {
            for column in 0..<columns {
                var histogram = [Int](repeating: 0, count: 256), count = 0
                for y in (row * size)..<min(height, (row + 1) * size) {
                    for x in (column * size)..<min(width, (column + 1) * size) {
                        histogram[Int(pixels[y * width + x])] += 1
                        count += 1
                    }
                }
                var level = 255, seen = histogram[255]
                while level > 0, seen * 10 < count { level -= 1; seen += histogram[level] }
                blocks[row * columns + column] = Float(level)
            }
        }
        // A block inside a thick beam or a bracket has no paper; ask its neighbours.
        func filtered(_ source: [Float], _ combine: ([Float]) -> Float) -> [Float] {
            (0..<rows * columns).map { index in
                let (row, column) = (index / columns, index % columns)
                var near: [Float] = []
                for r in max(0, row - 1)...min(rows - 1, row + 1) {
                    for c in max(0, column - 1)...min(columns - 1, column + 1) { near.append(source[r * columns + c]) }
                }
                return combine(near)
            }
        }
        let brightest = filtered(blocks) { $0.max() ?? 255 }
        return filtered(brightest) { max(1, $0.reduce(0, +) / Float($0.count)) }
    }
}
