import ScoreverseCore
import SwiftUI
import UniformTypeIdentifiers

struct LibraryView: View {
    @EnvironmentObject private var library: ScoreLibraryStore
    @AppStorage(SettingsKey.librarySort) private var sort = LibraryQuery.Sort.dateAdded
    @State private var query = LibraryQuery()
    @State private var showingImporter = false
    @State private var showingScanner = false
    @State private var scoreToDelete: ScoreDocument?
    @State private var scoreToEdit: ScoreDocument?

    private let columns = [GridItem(.adaptive(minimum: 150, maximum: 240), spacing: 18, alignment: .top)]

    private var visibleScores: [ScoreDocument] {
        var query = query
        query.sort = sort
        return query.apply(to: library.scores, collections: library.collections)
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    if library.scores.isEmpty {
                        emptyState
                    } else {
                        CollectionBar(scope: $query.scope)
                        if visibleScores.isEmpty { noMatches } else { grid }
                    }
                }
                .padding()
            }
            .background(Color(uiColor: .systemGroupedBackground))
            .navigationTitle("Library")
            .searchable(text: $query.text, prompt: "Title, composer, instrument…")
            .navigationDestination(for: UUID.self) { id in
                if library.score(id) != nil {
                    TabbedScoresView(opening: id, existing: Set(library.scores.map(\.id)))
                }
            }
            .toolbar { controls }
            .fileImporter(
                isPresented: $showingImporter,
                allowedContentTypes: [.pdf],
                allowsMultipleSelection: true
            ) { result in
                switch result {
                case .success(let urls):
                    Task { await library.importPDFs(from: urls) }
                case .failure(let error):
                    library.notice = .init(title: "Import failed", message: error.localizedDescription)
                }
            }
            .fullScreenCover(isPresented: $showingScanner) { ScannerView() }
            .sheet(item: $scoreToEdit) { ScoreDetailsView(score: $0) }
            .alert("Delete this score?", isPresented: .isPresent($scoreToDelete), presenting: scoreToDelete) { score in
                Button("Delete", role: .destructive) { library.delete(score) }
                Button("Cancel", role: .cancel) {}
            } message: { score in
                Text("“\(score.title)” and its annotations will be removed from this device.")
            }
        }
    }

    @ToolbarContentBuilder
    private var controls: some ToolbarContent {
        ToolbarItemGroup(placement: .topBarTrailing) {
            Menu {
                Picker("Sort by", selection: $sort) {
                    ForEach(LibraryQuery.Sort.allCases) { Text($0.label).tag($0) }
                }
            } label: {
                Label("Sort", systemImage: "arrow.up.arrow.down")
            }
            if library.isImporting {
                ProgressView()
            } else {
                Menu {
                    Button { showingImporter = true } label: { Label("Import PDF", systemImage: "square.and.arrow.down") }
                    Button { showingScanner = true } label: { Label("Scan paper", systemImage: "doc.viewfinder") }
                } label: {
                    Label("Add score", systemImage: "plus")
                }
            }
        }
    }

    private var grid: some View {
        LazyVGrid(columns: columns, spacing: 24) {
            ForEach(visibleScores) { score in
                NavigationLink(value: score.id) {
                    ScoreCard(score: score, fileURL: library.fileURL(for: score))
                }
                .buttonStyle(.plain)
                .contextMenu {
                    Button { library.toggleFavorite(score) } label: {
                        Label(
                            score.isFavorite ? "Remove from favorites" : "Add to favorites",
                            systemImage: score.isFavorite ? "star.slash" : "star"
                        )
                    }
                    Button { scoreToEdit = score } label: { Label("Edit details", systemImage: "info.circle") }
                    Button(role: .destructive) { scoreToDelete = score } label: {
                        Label("Delete score", systemImage: "trash")
                    }
                }
            }
        }
    }

    private var emptyState: some View {
        ContentUnavailableView {
            Label("Your library is empty", systemImage: "music.note")
        } description: {
            Text("Import a PDF score to start building your music library.")
        } actions: {
            Button("Import your first score") { showingImporter = true }
                .buttonStyle(.borderedProminent)
                .disabled(library.isImporting)
            Button("Scan paper") { showingScanner = true }
        }
        .frame(minHeight: 320)
    }

    @ViewBuilder
    private var noMatches: some View {
        if query.text.isEmpty {
            ContentUnavailableView(
                "No scores here yet",
                systemImage: "music.note.list",
                description: Text("Touch and hold a score in All to add it to favorites or a collection.")
            )
        } else {
            ContentUnavailableView.search(text: query.text)
        }
    }
}

private struct ScoreCard: View {
    let score: ScoreDocument
    private let thumbnailer: PageThumbnailer

    init(score: ScoreDocument, fileURL: URL) {
        self.score = score
        thumbnailer = PageThumbnailer(url: fileURL)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            PageThumbnail(thumbnailer: thumbnailer, pageIndex: 0)
                .clipShape(RoundedRectangle(cornerRadius: 6))
                .shadow(color: .black.opacity(0.2), radius: 4, y: 2)
                .frame(maxWidth: .infinity)
                .frame(height: 210)
                .overlay(alignment: .topTrailing) {
                    if score.isFavorite {
                        Image(systemName: "star.fill")
                            .foregroundStyle(.yellow)
                            .padding(6)
                            .background(.black.opacity(0.6), in: Circle())
                            .accessibilityLabel("Favorite")
                    }
                }
            Text(score.title)
                .font(.headline)
                .lineLimit(2)
            if !score.composer.isEmpty {
                Text(score.composer).font(.subheadline).lineLimit(1)
            }
            Text(details)
                .font(.caption)
                .foregroundStyle(.secondary)
        }
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }

    private var details: String {
        var parts: [String] = []
        if let pages = score.pageCount { parts.append(pages == 1 ? "1 page" : "\(pages) pages") }
        if !score.musicalKey.isEmpty { parts.append(score.musicalKey) }
        if let level = score.difficulty { parts.append("Level \(level)") }
        return parts.joined(separator: " · ")
    }
}

private extension LibraryQuery.Sort {
    var label: String {
        switch self {
        case .dateAdded: return "Date added"
        case .lastOpened: return "Last opened"
        case .title: return "Title"
        case .composer: return "Composer"
        }
    }
}

extension Binding where Value == Bool {
    /// True while an optional has a value; setting it to false clears the optional.
    static func isPresent<Wrapped>(_ value: Binding<Wrapped?>) -> Binding<Bool> {
        Binding(get: { value.wrappedValue != nil }, set: { if !$0 { value.wrappedValue = nil } })
    }
}
