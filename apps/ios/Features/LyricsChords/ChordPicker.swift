import ScoreverseCore
import SwiftUI

/// Chooses a chord for a word, and the letter it stands on.
struct ChordPicker: View {
    let target: ChordTarget
    let usedChords: [Chord]
    /// Nil removes the chord.
    let onSave: (String?, Int) -> Void

    @AppStorage(SettingsKey.chordInstrument) private var instrument = ChordInstrument.guitar
    @Environment(\.dismiss) private var dismiss
    @State private var text: String
    @State private var offset: Int
    private let hadChord: Bool

    private static let roots = ["C", "C#", "Db", "D", "Eb", "E", "F", "F#", "Gb", "G", "Ab", "A", "Bb", "B"]
    private let columns = [GridItem(.adaptive(minimum: 58), spacing: 8)]

    init(target: ChordTarget, usedChords: [Chord], onSave: @escaping (String?, Int) -> Void) {
        self.target = target
        self.usedChords = usedChords
        self.onSave = onSave
        let current = target.word.first { $0.chord != nil }
        hadChord = current != nil
        _text = State(initialValue: current?.chord ?? "")
        _offset = State(initialValue: current?.offset ?? target.start)
    }

    private var chord: Chord? { Chord(text) }

    var body: some View {
        NavigationStack {
            Form {
                if target.text.count > 1 {
                    Section("Above which letter?") {
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 4) {
                                ForEach(Array(target.text.enumerated()), id: \.offset) { index, letter in
                                    choice(String(letter), isSelected: offset == target.start + index) {
                                        offset = target.start + index
                                    }
                                    .accessibilityLabel("Letter \(index + 1), \(String(letter))")
                                }
                            }
                        }
                    }
                }
                if !usedChords.isEmpty {
                    Section("In this song") {
                        grid(usedChords.map(\.text)) { name in
                            choice(Chord.display(name), isSelected: text == name) { text = name }
                        }
                    }
                }
                Section("Root") {
                    grid(Self.roots) { root in
                        choice(Chord.display(root), isSelected: chord?.root.text == root) {
                            text = root + (chord?.suffix ?? "")
                        }
                        .accessibilityLabel("Root \(Chord.display(root))")
                    }
                }
                if let chord {
                    Section("Type") {
                        grid(Chord.commonSuffixes) { suffix in
                            choice(suffix.isEmpty ? "major" : suffix, isSelected: chord.suffix == suffix) {
                                text = Chord(root: chord.root, suffix: suffix, bass: chord.bass).text
                            }
                        }
                    }
                }
                Section("Or type it") {
                    TextField("Chord, for example D/F#", text: $text)
                        .autocorrectionDisabled()
                }
                if let chord {
                    Section("How to play \(chord.displayText)") {
                        Picker("Instrument", selection: $instrument) {
                            ForEach(ChordInstrument.allCases) { Text($0.rawValue).tag($0) }
                        }
                        ChordShapesRow(chord: chord, instrument: instrument)
                    }
                }
                if hadChord {
                    Button("Remove chord", role: .destructive) { finish(nil) }
                }
            }
            .navigationTitle(target.isEndOfLine ? "Chord at end of line" : "Chord for “\(target.text)”")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    // Brackets would break the song text; other marks such as N.C. are fine.
                    Button("Save") { finish(text.trimmingCharacters(in: .whitespaces)) }
                        .disabled(text.allSatisfy(\.isWhitespace) || text.contains { "[]\n".contains($0) })
                }
            }
        }
    }

    private func finish(_ name: String?) {
        onSave(name, offset)
        dismiss()
    }

    private func grid<Content: View>(_ items: [String], @ViewBuilder content: @escaping (String) -> Content) -> some View {
        LazyVGrid(columns: columns, spacing: 8) { ForEach(items, id: \.self, content: content) }
    }

    private func choice(_ label: String, isSelected: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(label).lineLimit(1).minimumScaleFactor(0.5).frame(minWidth: 20, maxWidth: .infinity, minHeight: 28)
        }
        // Borderless styles keep each button in a form row separate.
        .buttonStyle(.bordered)
        .tint(isSelected ? .accentColor : .secondary)
        .accessibilityAddTraits(isSelected ? .isSelected : [])
    }
}
