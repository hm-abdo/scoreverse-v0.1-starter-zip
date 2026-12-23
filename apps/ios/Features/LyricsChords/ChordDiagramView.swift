import ScoreverseCore
import SwiftUI

/// A small picture of where to put the fingers.
struct FretDiagram: View {
    let shape: ChordShape

    var body: some View {
        VStack(spacing: 4) {
            Canvas { context, size in draw(in: &context, size: size) }
                .frame(width: 84, height: 100)
            Text(shape.text).font(.caption).monospacedDigit().foregroundStyle(.secondary)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Frets " + shape.frets.map { $0.map(String.init) ?? "muted" }.joined(separator: ", "))
    }

    private func draw(in context: inout GraphicsContext, size: CGSize) {
        let rows = 4
        let highest = shape.frets.compactMap { $0 }.max() ?? 0
        // Start at the nut when everything fits there.
        let firstFret = highest <= rows ? 1 : shape.position
        let area = CGRect(x: 18, y: 16, width: size.width - 26, height: size.height - 20)
        let columnWidth = area.width / Double(shape.frets.count - 1), rowHeight = area.height / Double(rows)
        func x(_ string: Int) -> Double { area.minX + Double(string) * columnWidth }
        func middle(_ fret: Int) -> Double { area.minY + (Double(fret - firstFret) + 0.5) * rowHeight }

        var grid = Path()
        for string in shape.frets.indices {
            grid.move(to: CGPoint(x: x(string), y: area.minY))
            grid.addLine(to: CGPoint(x: x(string), y: area.maxY))
        }
        for row in 0...rows {
            let y = area.minY + Double(row) * rowHeight
            grid.move(to: CGPoint(x: area.minX, y: y))
            grid.addLine(to: CGPoint(x: area.maxX, y: y))
        }
        context.stroke(grid, with: .color(.secondary), lineWidth: 1)

        if firstFret == 1 {
            context.fill(Path(CGRect(x: area.minX, y: area.minY - 3, width: area.width, height: 4)), with: .color(.primary))
        } else {
            context.draw(Text("\(firstFret)").font(.caption2), at: CGPoint(x: 6, y: middle(firstFret)))
        }
        if let barre = shape.barre, let first = shape.frets.firstIndex(of: barre), let last = shape.frets.lastIndex(of: barre) {
            let bar = CGRect(x: x(first) - 5, y: middle(barre) - 5, width: x(last) - x(first) + 10, height: 10)
            context.fill(Path(roundedRect: bar, cornerRadius: 5), with: .color(.primary))
        }
        for (string, fret) in shape.frets.enumerated() {
            if let fret, fret > 0 {
                let dot = CGRect(x: x(string) - 5, y: middle(fret) - 5, width: 10, height: 10)
                context.fill(Path(ellipseIn: dot), with: .color(.primary))
            } else {
                context.draw(Text(fret == nil ? "×" : "○").font(.caption2), at: CGPoint(x: x(string), y: 6))
            }
        }
    }
}

/// One octave of a piano with the chord's notes marked. The root is darker.
struct PianoDiagram: View {
    let chord: Chord

    var body: some View {
        let notes = chord.pitchClasses ?? []
        Canvas { context, size in
            let whites = [0, 2, 4, 5, 7, 9, 11], width = size.width / 7
            func color(_ note: Int, _ plain: Color) -> Color {
                note == chord.root.pitchClass ? .blue : notes.contains(note) ? .cyan : plain
            }
            for (index, note) in whites.enumerated() {
                let key = CGRect(x: Double(index) * width, y: 0, width: width, height: size.height)
                context.fill(Path(key), with: .color(color(note, .white)))
                context.stroke(Path(key), with: .color(.gray), lineWidth: 1)
            }
            for (note, position) in [(1, 1.0), (3, 2), (6, 4), (8, 5), (10, 6)] {
                let key = CGRect(x: position * width - width * 0.3, y: 0, width: width * 0.6, height: size.height * 0.62)
                context.fill(Path(key), with: .color(color(note, .black)))
                context.stroke(Path(key), with: .color(.gray), lineWidth: 1)
            }
        }
        .frame(width: 168, height: 90)
        .accessibilityElement()
        .accessibilityLabel(notes.map { NoteReading.names[$0] }.joined(separator: ", "))
    }
}

/// Fingerings for one chord, easiest first.
struct ChordShapesRow: View {
    let chord: Chord
    let instrument: ChordInstrument

    var body: some View {
        if let fretted = instrument.fretted {
            let shapes = fretted.shapes(for: chord)
            if shapes.isEmpty {
                Text("No diagram for this chord.").foregroundStyle(.secondary)
            } else {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 16) { ForEach(shapes, id: \.self) { FretDiagram(shape: $0) } }
                }
            }
        } else {
            PianoDiagram(chord: chord)
        }
    }
}

enum ChordInstrument: String, CaseIterable, Identifiable {
    case guitar = "Guitar", ukulele = "Ukulele", mandolin = "Mandolin", piano = "Piano"
    var id: Self { self }

    /// Nil for the piano.
    var fretted: FrettedInstrument? { FrettedInstrument.all.first { $0.name == rawValue } }
}

/// Every chord of a song with its positions.
struct ChordListView: View {
    let chords: [Chord]
    @AppStorage(SettingsKey.chordInstrument) private var instrument = ChordInstrument.guitar
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            List {
                Picker("Instrument", selection: $instrument) {
                    ForEach(ChordInstrument.allCases) { Text($0.rawValue).tag($0) }
                }
                ForEach(chords, id: \.text) { chord in
                    Section(chord.displayText) { ChordShapesRow(chord: chord, instrument: instrument) }
                        .textCase(nil)
                }
            }
            .overlay {
                if chords.isEmpty { ContentUnavailableView("This song has no chords yet", systemImage: "guitars") }
            }
            .navigationTitle("Chords")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
    }
}
