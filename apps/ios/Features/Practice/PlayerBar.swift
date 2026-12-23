import AVFoundation
import ScoreverseCore
import SwiftUI
import UniformTypeIdentifiers

/// Recordings and audio or video files of a score, shown under the music.
struct PlayerBar: View {
    let score: ScoreDocument
    /// The page now shown, for learning page turns.
    let pageIndex: Int
    @ObservedObject var player: PlayerModel
    @ObservedObject var recorder: SoundRecorder
    @EnvironmentObject private var library: ScoreLibraryStore
    @EnvironmentObject private var metronome: MetronomeEngine
    @State private var items: [MediaItem] = []
    @State private var isImporting = false
    @State private var isCopying = false
    @State private var showingNotes = false
    @State private var isRenaming = false
    @State private var newTitle = ""
    @State private var isDeleting = false

    var body: some View {
        VStack(spacing: 10) {
            HStack {
                fileMenu
                Spacer()
                if isCopying { ProgressView() }
                recordButton
            }
            if player.item != nil {
                PlayerTimeline(player: player, clock: player.clock)
                ViewThatFits(in: .horizontal) {
                    HStack(spacing: 12) {
                        transport
                        Divider().frame(height: 24)
                        practiceControls
                    }
                    VStack(spacing: 10) {
                        HStack(spacing: 12) { transport }
                        HStack(spacing: 12) { practiceControls }
                    }
                }
                if player.isLearning {
                    Text("Turn the pages as you listen. They will turn by themselves next time.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
        }
        .buttonStyle(.bordered)
        .padding(.horizontal)
        .padding(.vertical, 10)
        .background(.bar)
        .onAppear {
            reload()
            if player.item == nil, let first = items.first { load(first) }
        }
        .onChange(of: player.isLearning) { _, isLearning in
            if !isLearning { saveMap() }
        }
        .sheet(isPresented: $showingNotes) {
            if let item = player.item { MediaNotesView(item: item, player: player) }
        }
        .fileImporter(isPresented: $isImporting, allowedContentTypes: [.audio, .movie]) { result in
            switch result {
            case .success(let url): add(url)
            case .failure(let error): library.notice = .init(title: "Import failed", message: error.localizedDescription)
            }
        }
        .alert("Rename", isPresented: $isRenaming) {
            TextField("Name", text: $newTitle)
            Button("Save", action: rename)
            Button("Cancel", role: .cancel) {}
        }
        .alert("Delete “\(player.item?.title ?? "")”?", isPresented: $isDeleting) {
            Button("Delete", role: .destructive, action: delete)
            Button("Cancel", role: .cancel) {}
        } message: {
            Text("The file, its notes and its page turns will be removed from this device.")
        }
        .alert("This file cannot be played", isPresented: .isPresent($player.errorMessage)) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(player.errorMessage ?? "")
        }
    }

    // MARK: Controls

    private var fileMenu: some View {
        Menu {
            ForEach(items) { item in
                Button { load(item) } label: {
                    Label(item.title, systemImage: item.kind == .video ? "film" : item.kind == .audio ? "music.note" : "mic")
                }
            }
            Divider()
            Button { isImporting = true } label: { Label("Import audio or video", systemImage: "square.and.arrow.down") }
            if let item = player.item {
                ShareLink(item: library.fileURL(for: item)) { Label("Share", systemImage: "square.and.arrow.up") }
                Button {
                    newTitle = item.title
                    isRenaming = true
                } label: { Label("Rename", systemImage: "pencil") }
                if !player.map.isEmpty {
                    Button {
                        player.clearMap()
                        saveMap()
                    } label: { Label("Forget page turns", systemImage: "arrow.uturn.backward") }
                }
                Button(role: .destructive) { isDeleting = true } label: { Label("Delete", systemImage: "trash") }
            }
        } label: {
            Label(player.item?.title ?? "Choose or import a file", systemImage: "waveform").lineLimit(1)
        }
        .disabled(recorder.isRecording)
    }

    private var recordButton: some View {
        Button { recorder.isRecording ? recorder.stop() : record() } label: {
            if let start = recorder.startDate {
                Label { Text(start, style: .timer).monospacedDigit() } icon: { Image(systemName: "stop.fill") }
            } else {
                Label("Record", systemImage: "record.circle")
            }
        }
        .tint(.red)
        .accessibilityLabel(recorder.isRecording ? "Stop recording" : "Record")
    }

    @ViewBuilder
    private var transport: some View {
        Button { player.seek(to: player.clock.time - 5) } label: { Image(systemName: "gobackward.5") }
            .accessibilityLabel("Back 5 seconds")
        Button { player.toggle() } label: {
            Image(systemName: player.isPlaying ? "pause.fill" : "play.fill").frame(width: 24)
        }
        .buttonStyle(.borderedProminent)
        .accessibilityLabel(player.isPlaying ? "Pause" : "Play")
        Menu {
            Picker("Speed", selection: $player.rate) {
                ForEach(PlayerModel.rates, id: \.self) { Text(Self.percent($0)).tag($0) }
            }
        } label: { Text(Self.percent(player.rate)).monospacedDigit() }
            .accessibilityLabel("Speed \(Self.percent(player.rate))")
    }

    @ViewBuilder
    private var practiceControls: some View {
        Button("A") { player.loop.setStart(player.clock.time) }
            .tint(player.loop.start == nil ? .secondary : .accentColor)
            .accessibilityLabel("Loop from here")
        Button("B") { player.loop.setEnd(player.clock.time) }
            .tint(player.loop.end == nil ? .secondary : .accentColor)
            .accessibilityLabel("Loop to here")
        if player.loop != LoopRange() {
            Button { player.loop = LoopRange() } label: { Image(systemName: "xmark") }
                .accessibilityLabel("Remove loop")
        }
        Button { showingNotes = true } label: { Image(systemName: "text.bubble") }
            .accessibilityLabel("Notes")
        Button { player.isLearning ? player.stopLearning() : player.startLearning(page: pageIndex) } label: {
            Label(player.isLearning ? "Finish" : "Learn page turns", systemImage: "book.pages")
                .labelStyle(.titleAndIcon)
                .lineLimit(1)
        }
        .tint(player.isLearning ? .orange : .accentColor)
    }

    static func percent(_ rate: Float) -> String { "\(Int((rate * 100).rounded()))%" }

    // MARK: Actions

    private func reload() {
        items = library.media(for: score.id)
    }

    private func load(_ item: MediaItem) {
        saveMap()
        player.load(item, url: library.fileURL(for: item), map: library.timingMap(for: item))
    }

    private func saveMap() {
        if let item = player.item { library.save(player.map, for: item) }
    }

    private func add(_ url: URL) {
        isCopying = true
        Task {
            if let item = await library.importMedia(from: url, scoreID: score.id) { load(item) }
            isCopying = false
            reload()
        }
    }

    private func record() {
        guard let folder = library.mediaDirectory else { return }
        // Switching the sound system to recording stops the metronome, so start it again.
        let wasTicking = metronome.isRunning
        metronome.stop()
        Task {
            do {
                try await recorder.start(scoreID: score.id, in: folder) { item in
                    library.save(item)
                    if !player.isPlaying { load(item) }
                    reload()
                }
            } catch {
                library.notice = .init(title: "Recording not started", message: error.localizedDescription)
            }
            if wasTicking { metronome.start() }
        }
    }

    private func rename() {
        let title = newTitle.trimmingCharacters(in: .whitespacesAndNewlines)
        guard var item = player.item, !title.isEmpty else { return }
        item.title = title
        library.save(item)
        reload()
        load(item)
    }

    private func delete() {
        guard let item = player.item else { return }
        player.unload()
        library.delete(item)
        reload()
        if let next = items.first { load(next) }
    }
}

private struct PlayerTimeline: View {
    @ObservedObject var player: PlayerModel
    @ObservedObject var clock: PlayerClock

    var body: some View {
        HStack(spacing: 10) {
            Text(Self.format(clock.time))
            Slider(value: Binding(get: { min(clock.time, length) }, set: { player.seek(to: $0) }), in: 0...length)
                .overlay {
                    if let range = player.loop.range {
                        GeometryReader { area in
                            Capsule().fill(.orange.opacity(0.45))
                                .frame(width: area.size.width * (range.upperBound - range.lowerBound) / length, height: 8)
                                .offset(x: area.size.width * range.lowerBound / length, y: area.size.height / 2 - 4)
                        }
                        .allowsHitTesting(false)
                    }
                }
                .accessibilityLabel("Position")
                .accessibilityValue(Self.format(clock.time))
            Text(Self.format(player.duration))
        }
        .font(.caption)
        .monospacedDigit()
    }

    private var length: Double { max(player.duration, 0.1) }

    static func format(_ seconds: Double) -> String {
        let whole = Int(max(0, seconds))
        return whole >= 3600 ? String(format: "%d:%02d:%02d", whole / 3600, whole / 60 % 60, whole % 60)
            : String(format: "%d:%02d", whole / 60, whole % 60)
    }
}

/// Remarks at moments in a recording. Tapping one plays from there.
struct MediaNotesView: View {
    let item: MediaItem
    let player: PlayerModel
    @EnvironmentObject private var library: ScoreLibraryStore
    @Environment(\.dismiss) private var dismiss
    @State private var notes: [MediaNote] = []
    @State private var text = ""
    @State private var time = 0.0

    var body: some View {
        NavigationStack {
            List {
                HStack {
                    TextField("Note at \(PlayerTimeline.format(time))", text: $text).onSubmit(add)
                    Button("Add", action: add).disabled(text.allSatisfy(\.isWhitespace))
                }
                ForEach(notes) { note in
                    Button {
                        player.seek(to: note.time)
                        dismiss()
                    } label: {
                        HStack(alignment: .firstTextBaseline) {
                            Text(PlayerTimeline.format(note.time)).monospacedDigit().foregroundStyle(.secondary)
                            Text(note.text).foregroundStyle(.primary)
                        }
                    }
                }
                .onDelete { offsets in
                    offsets.map { notes[$0] }.forEach(library.delete)
                    reload()
                }
            }
            .navigationTitle("Notes")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
        .presentationDetents([.medium, .large])
        .onAppear {
            // The note belongs to the moment the button was tapped.
            time = player.clock.time
            reload()
        }
    }

    private func reload() {
        notes = library.notes(for: item)
    }

    private func add() {
        let text = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty else { return }
        library.add(MediaNote(time: time, text: text), to: item)
        self.text = ""
        reload()
    }
}

/// The picture of a video, without controls of its own.
struct VideoPane: UIViewRepresentable {
    let player: AVPlayer

    final class PlayerView: UIView {
        override class var layerClass: AnyClass { AVPlayerLayer.self }
        var playerLayer: AVPlayerLayer? { layer as? AVPlayerLayer }
    }

    func makeUIView(context: Context) -> PlayerView {
        let view = PlayerView()
        view.backgroundColor = .black
        view.playerLayer?.player = player
        return view
    }

    func updateUIView(_ view: PlayerView, context: Context) {}
}
