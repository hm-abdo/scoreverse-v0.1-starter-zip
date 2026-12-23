import ScoreverseCore
import SwiftUI

/// Edits a song: type the words, tap them to place chords, fill in the details.
/// Changes are saved by themselves.
struct SongEditorView: View {
    private enum Mode: String, CaseIterable, Identifiable {
        case words = "Words", chords = "Chords", details = "Details"
        var id: Self { self }
    }

    @EnvironmentObject private var library: ScoreLibraryStore
    @Environment(\.dismiss) private var dismiss
    @Environment(\.scenePhase) private var scenePhase
    @State private var song: Song
    @State private var mode = Mode.words
    @State private var target: ChordTarget?

    init(song: Song) {
        _song = State(initialValue: song)
    }

    var body: some View {
        NavigationStack {
            Group {
                switch mode {
                case .words: words
                case .chords: chords
                case .details: details
                }
            }
            .safeAreaInset(edge: .top) {
                Picker("Edit", selection: $mode) {
                    ForEach(Mode.allCases) { Text($0.rawValue).tag($0) }
                }
                .pickerStyle(.segmented)
                .padding()
                .background(.bar)
            }
            .navigationTitle(song.title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") {
                        save()
                        dismiss()
                    }
                }
            }
        }
        .sheet(item: $target) { target in
            ChordPicker(target: target, usedChords: Song(body: song.body).shownChords) { name, offset in
                place(name, at: offset, target)
            }
        }
        .task(id: song.body) {
            try? await Task.sleep(for: .seconds(1))
            if !Task.isCancelled { save() }
        }
        .onChange(of: scenePhase) { _, phase in
            if phase != .active { save() }
        }
    }

    private func save() {
        guard let stored = library.song(song.id), stored.body != song.body else { return }
        library.save(song)
    }

    // MARK: Words

    private var words: some View {
        VStack(alignment: .leading, spacing: 8) {
            TextEditor(text: $song.body)
                .font(.system(.body, design: .monospaced))
                .accessibilityLabel("Song text")
            HStack {
                Text("Chords stand in brackets: [G]word. Lines in braces are details.")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                Spacer()
                Button("Convert chord lines") { song.body = SongText.convertingChordLines(in: song.body) }
                    .font(.footnote)
                    .accessibilityHint("For pasted songs with chords on their own line above the words")
            }
        }
        .padding()
    }

    // MARK: Chords

    private var chords: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                Text(song.transpose == 0 ? "Tap a word to add or change its chord."
                     : "Tap a word to add or change its chord. Chords are shown in the original key here.")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                ForEach(SongText.lines(of: song.body)) { line in
                    HStack(alignment: .bottom) {
                        SongLineView(line: line, style: SongStyle(encoded: nil)) { word in
                            target = ChordTarget(line: line.index, word: word)
                        }
                        if case .lyrics = line.kind {
                            Button { target = ChordTarget(line: line.index, word: []) } label: {
                                Image(systemName: "plus.circle").foregroundStyle(.secondary)
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel("Add chord at end of line")
                        }
                    }
                }
            }
            .padding(24)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private func place(_ name: String?, at offset: Int, _ target: ChordTarget) {
        guard let line = SongText.lines(of: song.body).first(where: { $0.index == target.line }),
              case .lyrics(var lyrics) = line.kind else { return }
        if target.isEndOfLine {
            guard name != nil else { return }
            lyrics.text += "  "
            lyrics.setChord(name, at: lyrics.text.count)
        } else {
            // One chord moves within its word; a word with several keeps the others.
            if target.word.compactMap(\.chord).count == 1, let old = target.word.first(where: { $0.chord != nil }) {
                lyrics.setChord(nil, at: old.offset)
            }
            lyrics.setChord(name, at: offset)
        }
        song.body = SongText.replacing(line: target.line, with: lyrics, in: song.body)
    }

    // MARK: Details

    private var details: some View {
        Form {
            detail("Title", "title")
            detail("Artist", "artist")
            detail("Key, for example G or F#m", "key")
            detail("Capo", "capo").keyboardType(.numberPad)
        }
    }

    private func detail(_ label: String, _ name: String) -> some View {
        DetailField(label: label, initial: SongText.value(of: name, in: song.body) ?? "") {
            song.body = SongText.setting(name, to: $0, in: song.body)
        }
    }
}

/// Keeps the text exactly as typed. The song stores it trimmed, which would
/// otherwise swallow a space before the next word is typed.
private struct DetailField: View {
    let label: String
    let onChange: (String) -> Void
    @State private var text: String

    init(label: String, initial: String, onChange: @escaping (String) -> Void) {
        self.label = label
        self.onChange = onChange
        _text = State(initialValue: initial)
    }

    var body: some View {
        LabeledContent(label) {
            TextField(label, text: $text).multilineTextAlignment(.trailing)
        }
        .onChange(of: text) { _, new in onChange(new) }
    }
}

struct ChordTarget: Identifiable {
    let id = UUID()
    let line: Int
    /// Empty when adding a chord after the last word.
    let word: [LyricLine.Piece]

    var isEndOfLine: Bool { word.isEmpty }
    var text: String { word.map(\.text).joined().trimmingCharacters(in: .whitespaces) }
    var start: Int { word.first?.offset ?? 0 }
}
