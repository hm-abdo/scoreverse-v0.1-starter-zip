import ScoreverseCore
import SwiftUI

struct SongView: View {
    let song: Song
    @EnvironmentObject private var library: ScoreLibraryStore
    @EnvironmentObject private var handsFree: HandsFreeController
    @AppStorage(SettingsKey.pedalMapping) private var pedalMapping: String?
    @AppStorage(SettingsKey.songStyle) private var storedStyle: String?
    @StateObject private var scroller = SongScroller()
    @State private var isEditing = false
    @State private var settingUpHandsFree = false
    @State private var showingChords = false
    @State private var showingStyle = false
    @State private var shared: SharedFile?

    private var subtitle: String {
        let capo = song.capo.flatMap { $0 > 0 ? "Capo \($0)" : nil }
        return [song.artist, capo ?? ""].filter { !$0.isEmpty }.joined(separator: " · ")
    }

    /// Three minutes until the player says otherwise.
    private var duration: TimeInterval { song.duration ?? 180 }

    private var hasWords: Bool { song.shownLines.contains { $0.kind != .blank } }

    private var style: SongStyle { SongStyle(encoded: storedStyle) }

    private struct SharedFile: Identifiable {
        let url: URL
        var id: URL { url }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                if !subtitle.isEmpty { Text(subtitle).font(.title3).foregroundStyle(.secondary) }
                keyBar
                if hasWords {
                    SongSheetView(lines: song.shownLines, style: style)
                } else {
                    ContentUnavailableView {
                        Label("This song is empty", systemImage: "text.badge.plus")
                    } description: {
                        Text("Type or paste the words, then tap them to add chords.")
                    } actions: {
                        Button("Write song") { isEditing = true }.buttonStyle(.borderedProminent)
                    }
                }
            }
            .padding(24)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(SongScrollConnector(
                scroller: scroller,
                acceptsKeys: acceptsKeys,
                pedalMapping: PedalMapping(encoded: pedalMapping),
                onCommand: perform
            ))
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if hasWords {
                SongScrollBar(
                    scroller: scroller,
                    duration: Binding(get: { duration }, set: setDuration),
                    onToggle: toggleScrolling,
                    onHandsFree: toggleHandsFree
                )
            }
        }
        .overlay(alignment: .topTrailing) { HandsFreeBadge() }
        .onReceive(handsFree.commands) { if acceptsKeys { perform($0) } }
        .sheet(isPresented: $settingUpHandsFree) {
            HandsFreeSetupView { isLearned in if isLearned { handsFree.start() } }
        }
        .navigationTitle(song.title)
        // A large title would change height, and with it the speed, while scrolling.
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { controls }
        .sheet(isPresented: $showingChords) { ChordListView(chords: song.shownChords) }
        .sheet(item: $shared) { ActivityView(url: $0.url) }
        .fullScreenCover(isPresented: $isEditing) { SongEditorView(song: song) }
        // Keep the words lit while someone is playing from them.
        .onAppear { UIApplication.shared.isIdleTimerDisabled = true }
        .onDisappear {
            UIApplication.shared.isIdleTimerDisabled = false
            scroller.stop()
            handsFree.stop()
        }
        .onChange(of: acceptsKeys) { _, acceptsKeys in
            if !acceptsKeys { scroller.stop() }
        }
    }

    /// Kept out of the toolbar, where the system would hide some of the buttons in a menu.
    private var keyBar: some View {
        HStack(spacing: 12) {
            Button { transpose(by: -1) } label: { Image(systemName: "minus").frame(width: 20, height: 20) }
                .accessibilityLabel("Lower key")
            VStack(spacing: 0) {
                Text(song.shownKey.map { "Key \(Chord.display($0))" } ?? "Key").font(.headline)
                Text(song.transpose == 0 ? "Original" : String(format: "%+d", song.transpose))
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
            .frame(minWidth: 72)
            .accessibilityElement(children: .combine)
            Button { transpose(by: 1) } label: { Image(systemName: "plus").frame(width: 20, height: 20) }
                .accessibilityLabel("Raise key")
            Spacer()
            Button { showingChords = true } label: { Image(systemName: "guitars").frame(height: 20) }
                .accessibilityLabel("Chord diagrams")
            Button { showingStyle = true } label: { Image(systemName: "textformat.size").frame(height: 20) }
                .accessibilityLabel("Text style")
                .popover(isPresented: $showingStyle) {
                    SongStyleView(style: Binding(get: { style }, set: { storedStyle = $0.encoded }))
                }
        }
        .buttonStyle(.bordered)
    }

    @ToolbarContentBuilder
    private var controls: some ToolbarContent {
        ToolbarItemGroup(placement: .topBarTrailing) {
            Menu {
                Button { share(as: "pdf") } label: { Label("Share or print PDF", systemImage: "doc.richtext") }
                Button { share(as: "cho") } label: { Label("Share ChordPro file", systemImage: "doc.text") }
                Button(action: addToLibrary) { Label("Add PDF to library", systemImage: "books.vertical") }
            } label: { Label("Share", systemImage: "square.and.arrow.up") }
            Button { isEditing = true } label: { Label("Edit song", systemImage: "square.and.pencil") }
        }
    }

    /// False while a window is open over the song.
    private var acceptsKeys: Bool {
        !isEditing && !showingChords && !showingStyle && !settingUpHandsFree && shared == nil && library.notice == nil
    }

    /// Pedals and head movements. A song has no neighbours to move to.
    private func perform(_ command: ReaderCommand) {
        switch command {
        case .nextPage: scroller.turn(forward: true)
        case .previousPage: scroller.turn(forward: false)
        case .nextScore, .previousScore: break
        }
    }

    private func toggleHandsFree() {
        if handsFree.isOn { handsFree.stop() } else if handsFree.gesture == nil { settingUpHandsFree = true } else { handsFree.start() }
    }

    private func toggleScrolling() {
        if scroller.isRunning { return scroller.stop() }
        scroller.duration = duration
        if !scroller.start() {
            library.notice = .init(title: "Nothing to scroll", message: "The whole song is already on the screen.")
        }
    }

    private func setDuration(_ seconds: TimeInterval) {
        var song = song
        song.duration = seconds
        library.save(song)
        scroller.duration = seconds
    }

    /// Stays within one octave: twelve steps up is the original key again.
    private func transpose(by step: Int) {
        var song = song
        song.transpose = (song.transpose + step) % 12
        library.save(song)
    }

    private func write(as ending: String) throws -> URL {
        let name = song.title.components(separatedBy: CharacterSet(charactersIn: "/\\:")).joined(separator: "-")
        let folder = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let url = folder.appending(path: "\(name.prefix(60)).\(ending)")
        try (ending == "pdf" ? SongPDF.render(song, style: style) : Data(song.exportedText.utf8)).write(to: url)
        return url
    }

    private func share(as ending: String) {
        do {
            shared = SharedFile(url: try write(as: ending))
        } catch {
            library.notice = .init(title: "File not created", message: error.localizedDescription)
        }
    }

    /// As a score, the sheet can be drawn on and used in setlists.
    private func addToLibrary() {
        do {
            let url = try write(as: "pdf")
            Task {
                let before = library.scores.count
                await library.importPDFs(from: [url])
                if library.scores.count > before {
                    library.notice = .init(
                        title: "Added to library",
                        message: "You can draw on “\(song.title)” and put it in setlists. Later changes to the song will not change this copy."
                    )
                }
            }
        } catch {
            library.notice = .init(title: "File not created", message: error.localizedDescription)
        }
    }
}

/// Apple's share sheet, which also offers printing.
private struct ActivityView: UIViewControllerRepresentable {
    let url: URL

    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: [url], applicationActivities: nil)
    }

    func updateUIViewController(_ controller: UIActivityViewController, context: Context) {}
}
