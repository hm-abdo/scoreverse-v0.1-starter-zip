import ScoreverseCore
import SwiftUI

struct ScoreReaderView: View {
    let score: ScoreDocument
    @EnvironmentObject private var library: ScoreLibraryStore
    @StateObject private var model: ReaderModel
    @AppStorage(SettingsKey.drawWithFinger) private var drawWithFinger = true
    @Environment(\.scenePhase) private var scenePhase
    @State private var bookmarks: [Bookmark] = []
    @State private var isAnnotating = false
    @State private var isFullScreen = false
    @State private var showingPages = false
    @State private var showingDetails = false
    @State private var confirmingClear = false
    @State private var namingBookmark = false
    @State private var bookmarkName = ""
    private let thumbnailer: PageThumbnailer

    init(score: ScoreDocument, fileURL: URL, annotations: AnnotationStore) {
        self.score = score
        thumbnailer = PageThumbnailer(url: fileURL)
        _model = StateObject(wrappedValue: ReaderModel(score: score, fileURL: fileURL, annotations: annotations))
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
            }
            .onDisappear {
                model.annotations.saveAll()
                keepScreenOn(false)
            }
            .onChange(of: isFullScreen) { _, fullScreen in keepScreenOn(fullScreen) }
            .onChange(of: scenePhase) { _, phase in
                if phase != .active { model.annotations.saveAll() }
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
            PDFReaderView(model: model, isAnnotating: isAnnotating, drawWithFinger: drawWithFinger)
                .ignoresSafeArea(edges: isFullScreen ? .all : .bottom)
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
            Button { model.turnPage(by: -1) } label: { Label("Previous page", systemImage: "chevron.up") }
                .disabled(model.pageIndex == 0)
            Button { model.turnPage(by: 1) } label: { Label("Next page", systemImage: "chevron.down") }
                .disabled(model.pageIndex >= model.pageCount - 1)
            Button { isAnnotating.toggle() } label: {
                Label(
                    isAnnotating ? "Stop annotating" : "Annotate",
                    systemImage: isAnnotating ? "pencil.tip.crop.circle.fill" : "pencil.tip.crop.circle"
                )
            }
            Menu {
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

    /// In full screen the music stays lit, however long the piece is.
    private func keepScreenOn(_ on: Bool) {
        UIApplication.shared.isIdleTimerDisabled = on
    }
}
