import ScoreverseCore
import SwiftUI

/// A song with its chords above the words.
struct SongSheetView: View {
    let lines: [SongLine]
    let style: SongStyle

    var body: some View {
        if style.hasTwoColumns, let split = splitIndex {
            HStack(alignment: .top, spacing: 32) {
                column(lines[..<split])
                column(lines[split...])
            }
        } else {
            column(lines[...])
        }
    }

    private func column(_ lines: ArraySlice<SongLine>) -> some View {
        VStack(alignment: .leading, spacing: style.lineSpacing) {
            ForEach(lines) { SongLineView(line: $0, style: style) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    /// The gap between sections closest to the middle.
    private var splitIndex: Int? {
        lines.indices.dropFirst()
            .filter { lines[$0 - 1].kind == .blank && lines[$0].kind != .blank }
            .min { abs($0 - lines.count / 2) < abs($1 - lines.count / 2) }
    }
}

struct SongLineView: View {
    let line: SongLine
    let style: SongStyle
    /// When set, words can be tapped.
    var onTap: (([LyricLine.Piece]) -> Void)?

    var body: some View {
        content
            .padding(.leading, line.isChorus ? 12 : 0)
            .overlay(alignment: .leading) {
                if line.isChorus { Rectangle().fill(.secondary.opacity(0.4)).frame(width: 3) }
            }
    }

    @ViewBuilder
    private var content: some View {
        switch line.kind {
        case .heading(let text):
            Text(text).font(style.font(bold: true, scale: 0.85)).foregroundStyle(.secondary)
        case .comment(let text):
            Text(text).font(style.font(scale: 0.85)).italic().foregroundStyle(.secondary)
        case .preformatted(let text):
            Text(text).font(.system(size: style.size * 0.75, design: .monospaced))
        case .blank:
            Color.clear.frame(height: style.size * 0.6)
        case .lyrics(let lyrics):
            let hasChords = !lyrics.chords.isEmpty
            let row = WrappingRow(spacing: style.lineSpacing / 2) {
                ForEach(Array(lyrics.words.enumerated()), id: \.offset) { _, word in
                    if let onTap {
                        Button { onTap(word) } label: { self.word(word, hasChords: hasChords) }
                            .buttonStyle(.plain)
                            .accessibilityLabel(description(word))
                    } else {
                        self.word(word, hasChords: hasChords)
                    }
                }
            }
            if onTap == nil {
                row.accessibilityElement(children: .ignore)
                    .accessibilityLabel(lyrics.words.map(description).joined(separator: " "))
            } else {
                row
            }
        }
    }

    private func word(_ pieces: [LyricLine.Piece], hasChords: Bool) -> some View {
        HStack(alignment: .bottom, spacing: 0) {
            ForEach(Array(pieces.enumerated()), id: \.offset) { _, piece in
                VStack(alignment: .leading, spacing: 0) {
                    if hasChords {
                        Text(piece.chord.map(Chord.display) ?? " ")
                            .font(style.font(bold: true, scale: 0.85))
                            .foregroundStyle(style.chordColor.color)
                            .padding(.trailing, piece.chord == nil ? 0 : 5)
                    }
                    // Ordinary spaces at the end of a text take no room; these do.
                    Text(piece.text.isEmpty ? " " : piece.text.replacingOccurrences(of: " ", with: "\u{00A0}"))
                        .font(style.font())
                }
            }
        }
        .fixedSize()
        .contentShape(Rectangle())
    }

    /// "grace, C chord", for VoiceOver.
    private func description(_ pieces: [LyricLine.Piece]) -> String {
        let text = pieces.map(\.text).joined().trimmingCharacters(in: .whitespaces)
        let chords = pieces.compactMap(\.chord).map { "\(Chord.display($0)) chord" }
        return ([text] + chords).filter { !$0.isEmpty }.joined(separator: ", ")
    }
}

/// Places views side by side and starts a new row when the width is used up.
private struct WrappingRow: Layout {
    let spacing: Double

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        arrange(subviews, width: proposal.width ?? .infinity).size
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let origins = arrange(subviews, width: bounds.width).origins
        for (view, origin) in zip(subviews, origins) {
            view.place(at: CGPoint(x: bounds.minX + origin.x, y: bounds.minY + origin.y), proposal: .unspecified)
        }
    }

    private func arrange(_ subviews: Subviews, width: Double) -> (origins: [CGPoint], size: CGSize) {
        var origins: [CGPoint] = [], x = 0.0, y = 0.0, rowHeight = 0.0, widest = 0.0
        for view in subviews {
            let size = view.sizeThatFits(.unspecified)
            // Half a point of tolerance, since sizes are rounded.
            if x > 0, x + size.width > width + 0.5 {
                x = 0
                y += rowHeight + spacing
                rowHeight = 0
            }
            origins.append(CGPoint(x: x, y: y))
            x += size.width
            rowHeight = max(rowHeight, size.height)
            widest = max(widest, x)
        }
        return (origins, CGSize(width: widest, height: y + rowHeight))
    }
}
