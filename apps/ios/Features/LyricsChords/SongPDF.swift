import ScoreverseCore
import UIKit

/// Lays a song out on paper: wrapped lines, columns and as many pages as needed.
enum SongPDF {
    /// Something of a fixed height that can draw itself at a point.
    private struct Row {
        var height: Double
        var draw: (CGPoint) -> Void
    }

    static func render(_ song: Song, style: SongStyle, usesLetterPaper: Bool = Locale.current.measurementSystem == .us) -> Data {
        let page = usesLetterPaper ? CGRect(x: 0, y: 0, width: 612, height: 792) : CGRect(x: 0, y: 0, width: 595, height: 842)
        let area = page.insetBy(dx: 48, dy: 48)
        let gap = 28.0
        let columns = style.hasTwoColumns ? 2 : 1
        let columnWidth = (area.width - gap * Double(columns - 1)) / Double(columns)
        // Screen sizes are larger than print sizes.
        let size = max(8, style.size * 0.6)

        let info = UIGraphicsPDFRendererFormat()
        info.documentInfo = [kCGPDFContextTitle as String: song.title, kCGPDFContextAuthor as String: song.artist]
        return UIGraphicsPDFRenderer(bounds: page, format: info).pdfData { context in
            context.beginPage()
            var top = area.minY
            for row in headerRows(song, style: style, size: size, width: area.width) {
                row.draw(CGPoint(x: area.minX, y: top))
                top += row.height
            }
            top += size

            var column = 0, y = top
            let body = song.shownLines.flatMap { rows(for: $0, style: style, size: size, width: columnWidth) }
            for (index, row) in body.enumerated() {
                // Keep a heading together with the line after it.
                let isHeading = row.height < 0
                let height = abs(row.height)
                let needed = height + (isHeading && index + 1 < body.count ? abs(body[index + 1].height) : 0)
                if y + needed > area.maxY, y > top {
                    column += 1
                    if column == columns {
                        context.beginPage()
                        column = 0
                        top = area.minY
                    }
                    y = top
                }
                row.draw(CGPoint(x: area.minX + Double(column) * (columnWidth + gap), y: y))
                y += height
            }
        }
    }

    private static func headerRows(_ song: Song, style: SongStyle, size: Double, width: Double) -> [Row] {
        var details = song.artist.isEmpty ? [] : [song.artist]
        if let key = song.shownKey { details.append("Key: \(Chord.display(key))") }
        if let capo = song.capo, capo > 0 { details.append("Capo \(capo)") }
        return textRows(song.title, font: style.uiFont(size: size * 1.7, bold: true), color: .black, width: width)
            + textRows(details.joined(separator: "   ·   "), font: style.uiFont(size: size), color: .darkGray, width: width)
    }

    /// Heights of headings are negative, as a sign to keep them with the next row.
    private static func rows(for line: SongLine, style: SongStyle, size: Double, width: Double) -> [Row] {
        let indent = line.isChorus ? 10.0 : 0
        var rows: [Row]
        switch line.kind {
        case .blank:
            return [Row(height: size * 0.8) { _ in }]
        case .heading(let text):
            rows = textRows(text, font: style.uiFont(size: size * 0.9, bold: true), color: .darkGray, width: width - indent)
        case .comment(let text):
            rows = textRows(text, font: style.uiFont(size: size * 0.9), color: .darkGray, width: width - indent)
        case .preformatted(let text):
            let natural = size * 0.8
            let probe = (text as NSString).size(withAttributes: [.font: UIFont.monospacedSystemFont(ofSize: natural, weight: .regular)])
            // Tablature must not wrap, so shrink it to fit instead.
            let fitted = natural * min(1, (width - indent) / max(1, probe.width))
            let font = UIFont.monospacedSystemFont(ofSize: fitted, weight: .regular)
            rows = [Row(height: font.lineHeight) { origin in
                (text as NSString).draw(at: origin, withAttributes: [.font: font, .foregroundColor: UIColor.black])
            }]
        case .lyrics(let lyrics):
            rows = lyricRows(lyrics, style: style, size: size, width: width - indent)
        }
        var isHeading = false
        if case .heading = line.kind { isHeading = true }
        let keepsWithNext = isHeading
        return rows.map { row in
            Row(height: keepsWithNext ? -row.height : row.height) { origin in
                if indent > 0 {
                    UIColor.lightGray.setFill()
                    UIRectFill(CGRect(x: origin.x, y: origin.y, width: 1.5, height: row.height))
                }
                row.draw(CGPoint(x: origin.x + indent, y: origin.y))
            }
        }
    }

    private static func textRows(_ text: String, font: UIFont, color: UIColor, width: Double) -> [Row] {
        guard !text.isEmpty else { return [] }
        let string = NSAttributedString(string: text, attributes: [.font: font, .foregroundColor: color])
        let bounds = string.boundingRect(
            with: CGSize(width: width, height: .greatestFiniteMagnitude), options: .usesLineFragmentOrigin, context: nil)
        let height = bounds.height.rounded(.up)
        return [Row(height: height) { origin in
            string.draw(with: CGRect(origin: origin, size: CGSize(width: width, height: height)),
                        options: .usesLineFragmentOrigin, context: nil)
        }]
    }

    private static func lyricRows(_ lyrics: LyricLine, style: SongStyle, size: Double, width: Double) -> [Row] {
        let textStyle: [NSAttributedString.Key: Any] = [.font: style.uiFont(size: size), .foregroundColor: UIColor.black]
        let chordFont = style.uiFont(size: size * 0.85, bold: true)
        let chordStyle: [NSAttributedString.Key: Any] = [.font: chordFont, .foregroundColor: style.chordColor.uiColor]
        let chordHeight = lyrics.chords.isEmpty ? 0 : chordFont.lineHeight
        let height = chordHeight + style.uiFont(size: size).lineHeight + style.lineSpacing * 0.6

        struct Placed { var x: Double; var chord: NSString?; var text: NSString }
        var result: [[Placed]] = [[]], x = 0.0
        for word in lyrics.words {
            var pieces: [Placed] = [], wordWidth = 0.0
            for piece in word {
                let text = piece.text.replacingOccurrences(of: " ", with: "\u{00A0}") as NSString
                let chord = piece.chord.map { Chord.display($0) as NSString }
                pieces.append(Placed(x: wordWidth, chord: chord, text: text))
                wordWidth += max(text.size(withAttributes: textStyle).width,
                                 chord.map { $0.size(withAttributes: chordStyle).width + 4 } ?? 0)
            }
            if x > 0, x + wordWidth > width {
                result.append([])
                x = 0
            }
            result[result.count - 1] += pieces.map { Placed(x: $0.x + x, chord: $0.chord, text: $0.text) }
            x += wordWidth
        }
        return result.map { placed in
            Row(height: height) { origin in
                for piece in placed {
                    piece.chord?.draw(at: CGPoint(x: origin.x + piece.x, y: origin.y), withAttributes: chordStyle)
                    piece.text.draw(at: CGPoint(x: origin.x + piece.x, y: origin.y + chordHeight), withAttributes: textStyle)
                }
            }
        }
    }
}
