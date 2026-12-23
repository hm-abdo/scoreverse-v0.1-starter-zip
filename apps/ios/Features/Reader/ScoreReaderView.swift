import ScoreverseCore
import SwiftUI

struct ScoreReaderView: View {
    let score: ScoreDocument
    @Binding var isFullScreen: Bool
    @Binding var showsPlayer: Bool
    /// The neighbouring scores in a setlist, if any.
    let previousTitle: String?
    let nextTitle: String?
    /// Moves to another score: +1 for the next one, -1 for the previous.
    let onChangeScore: (_ offset: Int, _ startsAtEnd: Bool) -> Void
    /// True while something outside the reader covers it.
    let isCovered: Bool
    let onPageChange: (Int) -> Void
    /// Opens another score in a tab. Nil where tabs make no sense, as in a setlist.
    let onOpenAnother: (() -> Void)?
    @EnvironmentObject private var library: ScoreLibraryStore
    @EnvironmentObject private var metronome: MetronomeEngine
    @EnvironmentObject private var handsFree: HandsFreeController
    @StateObject private var model: ReaderModel
    @StateObject private var player = PlayerModel()
    @StateObject private var recorder = SoundRecorder()
    /// When this stretch of practice began.
    @State private var practiceStart: Date?
    @AppStorage(SettingsKey.pedalMapping) private var pedalMapping: String?
    @AppStorage(SettingsKey.drawWithFinger) private var drawWithFinger = true
    @Environment(\.scenePhase) private var scenePhase
    @State private var bookmarks: [Bookmark] = []
    @State private var isAnnotating = false
    @State private var showingPages = false
    @State private var showingDetails = false
    @State private var settingUpHandsFree = false
    @State private var confirmingClear = false
    @State private var namingBookmark = false
    @State private var bookmarkName = ""
    private let thumbnailer: PageThumbnailer

    init(
        score: ScoreDocument, fileURL: URL, annotations: AnnotationStore,
        isFullScreen: Binding<Bool>, showsPlayer: Binding<Bool>, startPage: Int,
        previousTitle: String? = nil, nextTitle: String? = nil,
        isCovered: Bool = false,
        onPageChange: @escaping (Int) -> Void = { _ in },
        onOpenAnother: (() -> Void)? = nil,
        onChangeScore: @escaping (_ offset: Int, _ startsAtEnd: Bool) -> Void = { _, _ in }
    ) {
        self.score = score
        _isFullScreen = isFullScreen
        _showsPlayer = showsPlayer
        self.previousTitle = previousTitle
        self.nextTitle = nextTitle
        self.isCovered = isCovered
        self.onPageChange = onPageChange
        self.onOpenAnother = onOpenAnother
        self.onChangeScore = onChangeScore
        thumbnailer = PageThumbnailer(url: fileURL)
        _model = StateObject(wrappedValue: ReaderModel(
            score: score, fileURL: fileURL, annotations: annotations, startPage: startPage
        ))
    }

    /// False while a sheet or dialog is open, so pedals and typing go there instead.
    private var acceptsKeys: Bool {
        !isCovered && !showingPages && !showingDetails && !settingUpHandsFree && !confirmingClear && !namingBookmark && model.errorMessage == nil
    }

    /// Every way of turning pages ends up here.
    private func perform(_ command: ReaderCommand) {
        switch command {
        case .nextPage:
            if model.pageIndex < model.pageCount - 1 { model.turnPage(by: 1) } else if nextTitle != nil { onChangeScore(1, false) }
        case .previousPage:
            if model.pageIndex > 0 { model.turnPage(by: -1) } else if previousTitle != nil { onChangeScore(-1, true) }
        case .nextScore:
            if nextTitle != nil { onChangeScore(1, false) }
        case .previousScore:
            if previousTitle != nil { onChangeScore(-1, false) }
        }
    }

    private var currentBookmark: Bookmark? { bookmarks.first { $0.pageIndex == model.pageIndex } }

    var body: some View {
        content
            .navigationTitle(score.title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar(.hidden, for: .tabBar)
            .toolbar(isFullScreen ? .hidden : .visible, for: .navigationBar)
            .statusBarHidden(isFullScreen)
            .persistentSystemOverlays(isFullScreen ? .hidden : .automatic)
            .toolbar { if model.document != nil { controls } }
            .onAppear {
                library.markOpened(score)
                bookmarks = library.bookmarks(for: score.id)
                practiceStart = Date()
                player.onPage = { [weak model] page in model?.go(toPage: page) }
            }
            .onDisappear {
                model.annotations.saveAll()
                recorder.stop()
                closePlayer()
                endPractice()
            }
            .onChange(of: scenePhase) { _, phase in
                if phase == .active {
                    practiceStart = practiceStart ?? Date()
                } else {
                    model.annotations.saveAll()
                    savePageTurns()
                    endPractice()
                }
                // The system silences apps in the background, so finish the recording properly.
                if phase == .background {
                    recorder.stop()
                    player.pause()
                }
            }
            .onChange(of: model.pageIndex) { _, page in
                player.pageChanged(to: page)
                onPageChange(page)
            }
            .sheet(isPresented: $showingPages) {
                PageOverviewView(
                    pageCount: model.pageCount,
                    currentPage: model.pageIndex,
                    bookmarks: bookmarks,
                    annotatedPages: library.annotations.annotatedPages(scoreID: score.id),
                    thumbnailer: thumbnailer,
                    onSelect: model.go(toPage:)
                )
            }
            .onReceive(handsFree.commands) { command in
                // No page turns behind an open window or under a pen.
                if acceptsKeys, !isAnnotating { perform(command) }
            }
            .sheet(isPresented: $settingUpHandsFree) {
                HandsFreeSetupView { isLearned in if isLearned { handsFree.start() } }
            }
            .sheet(isPresented: $showingDetails) { ScoreDetailsView(score: score) }
            .alert("Bookmark page \(model.pageIndex + 1)", isPresented: $namingBookmark) {
                TextField("Name", text: $bookmarkName)
                Button("Save", action: saveBookmark)
                Button("Cancel", role: .cancel) {}
            }
            .alert("Clear page \(model.pageIndex + 1)?", isPresented: $confirmingClear) {
                Button("Clear", role: .destructive) { model.annotations.clearPage(model.pageIndex) }
                Button("Cancel", role: .cancel) {}
            } message: {
                Text("All annotations on this page will be erased.")
            }
            .alert("Annotations", isPresented: .isPresent($model.errorMessage)) {
                Button("OK", role: .cancel) {}
            } message: {
                Text(model.errorMessage ?? "")
            }
    }

    @ViewBuilder
    private var content: some View {
        if model.document == nil {
            ContentUnavailableView(
                "This score can’t be opened",
                systemImage: "exclamationmark.triangle",
                description: Text("The PDF is missing or damaged. Delete it from the library and import it again.")
            )
        } else {
            VStack(spacing: 0) {
                music
                if showsPlayer, !isFullScreen {
                    PlayerBar(score: score, pageIndex: model.pageIndex, player: player, recorder: recorder)
                }
            }
        }
    }

    /// The score, with a video beside it on wide screens and above it on narrow ones.
    private var music: some View {
        GeometryReader { area in
            let layout = area.size.width > area.size.height
                ? AnyLayout(HStackLayout(spacing: 0)) : AnyLayout(VStackLayout(spacing: 0))
            layout {
                if showsPlayer, player.item?.kind == .video {
                    VideoPane(player: player.player)
                        .frame(
                            maxWidth: area.size.width > area.size.height ? area.size.width * 0.4 : .infinity,
                            maxHeight: area.size.width > area.size.height ? .infinity : area.size.height * 0.35
                        )
                        .accessibilityLabel("Video")
                }
                pages
            }
        }
    }

    private var pages: some View {
        PDFReaderView(
            model: model,
            isAnnotating: isAnnotating,
            drawWithFinger: drawWithFinger,
            acceptsKeys: acceptsKeys,
            pedalMapping: PedalMapping(encoded: pedalMapping),
            onCommand: perform
        )
            .ignoresSafeArea(edges: isFullScreen ? .all : .bottom)
            .overlay(alignment: .topLeading) { HandsFreeBadge() }
            .overlay(alignment: .topTrailing) {
                if isFullScreen {
                    Button { isFullScreen = false } label: {
                        Label("Exit full screen", systemImage: "arrow.down.right.and.arrow.up.left")
                            .labelStyle(.iconOnly)
                            .padding(12)
                            .background(.regularMaterial, in: Circle())
                    }
                    .opacity(0.7)
                    .padding()
                }
            }
    }

    private func closePlayer() {
        savePageTurns()
        player.unload()
    }

    private func savePageTurns() {
        if let item = player.item { library.save(player.map, for: item) }
    }

    /// Very short looks at a score are not practice.
    private func endPractice() {
        guard let start = practiceStart else { return }
        practiceStart = nil
        let seconds = Date().timeIntervalSince(start)
        if seconds >= 30 { library.addPractice(scoreID: score.id, start: start, seconds: seconds) }
    }

    @ToolbarContentBuilder
    private var controls: some ToolbarContent {
        ToolbarItem(placement: .principal) {
            Button { openPages() } label: {
                VStack(spacing: 0) {
                    Text(score.title).font(.headline).lineLimit(1)
                    Text("\(model.pageIndex + 1) / \(model.pageCount)")
                        .font(.caption)
                        .monospacedDigit()
                        .foregroundStyle(.secondary)
                }
            }
            .buttonStyle(.plain)
            .accessibilityLabel("\(score.title), page \(model.pageIndex + 1) of \(model.pageCount)")
            .accessibilityHint("Shows all pages")
            .accessibilityIdentifier("pageIndicator")
        }
        ToolbarItemGroup(placement: .topBarTrailing) {
            Button { perform(.previousPage) } label: { Label("Previous page", systemImage: "chevron.up") }
                .disabled(model.pageIndex == 0 && previousTitle == nil)
            Button { perform(.nextPage) } label: { Label("Next page", systemImage: "chevron.down") }
                .disabled(model.pageIndex >= model.pageCount - 1 && nextTitle == nil)
            Button { isAnnotating.toggle() } label: {
                Label(
                    isAnnotating ? "Stop annotating" : "Annotate",
                    systemImage: isAnnotating ? "pencil.tip.crop.circle.fill" : "pencil.tip.crop.circle"
                )
            }
            Menu {
                if let nextTitle {
                    Button { perform(.nextScore) } label: { Label("Next: \(nextTitle)", systemImage: "forward.end") }
                }
                if let previousTitle {
                    Button { perform(.previousScore) } label: {
                        Label("Previous: \(previousTitle)", systemImage: "backward.end")
                    }
                }
                if let onOpenAnother {
                    Button(action: onOpenAnother) { Label("Open another score", systemImage: "plus.square.on.square") }
                }
                Button { togglePlayer() } label: {
                    Label(showsPlayer ? "Hide player" : "Record and play along", systemImage: "waveform")
                }
                Button { metronome.toggle() } label: {
                    Label(metronome.isRunning ? "Stop metronome" : "Start metronome", systemImage: "metronome")
                }
                Button {
                    if handsFree.isOn { handsFree.stop() } else if handsFree.gesture == nil { settingUpHandsFree = true } else { handsFree.start() }
                } label: {
                    Label(handsFree.isOn ? "Turn off hands-free" : "Turn pages with your head", systemImage: "face.smiling")
                }
                Button { openPages() } label: { Label("All pages", systemImage: "square.grid.2x2") }
                bookmarkButton
                Button { isFullScreen = true } label: {
                    Label("Full screen", systemImage: "arrow.up.left.and.arrow.down.right")
                }
                Button { showingDetails = true } label: { Label("Edit details", systemImage: "info.circle") }
                Divider()
                Button(role: .destructive) { confirmingClear = true } label: {
                    Label("Clear annotations on this page", systemImage: "trash")
                }
            } label: {
                Label("More", systemImage: "ellipsis.circle")
            }
        }
    }

    @ViewBuilder
    private var bookmarkButton: some View {
        if let currentBookmark {
            Button {
                library.deleteBookmark(currentBookmark)
                bookmarks = library.bookmarks(for: score.id)
            } label: {
                Label("Remove bookmark", systemImage: "bookmark.slash")
            }
        } else {
            Button {
                bookmarkName = "Page \(model.pageIndex + 1)"
                namingBookmark = true
            } label: {
                Label("Bookmark this page", systemImage: "bookmark")
            }
        }
    }

    private func togglePlayer() {
        if showsPlayer {
            recorder.stop()
            closePlayer()
        }
        showsPlayer.toggle()
    }

    private func openPages() {
        // Save first, so the overview shows which pages have ink right now.
        model.annotations.saveAll()
        showingPages = true
    }

    private func saveBookmark() {
        let trimmed = bookmarkName.trimmingCharacters(in: .whitespacesAndNewlines)
        let label = trimmed.isEmpty ? "Page \(model.pageIndex + 1)" : trimmed
        library.setBookmark(scoreID: score.id, pageIndex: model.pageIndex, label: label)
        bookmarks = library.bookmarks(for: score.id)
    }
}
