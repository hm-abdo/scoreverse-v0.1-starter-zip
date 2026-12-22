import ScoreverseCore
import SwiftUI
import UniformTypeIdentifiers

struct LibraryView: View {
    @EnvironmentObject private var library: ScoreLibraryStore
    @State private var showingImporter = false
    @State private var scoreToDelete: ScoreDocument?

    private let columns = [GridItem(.adaptive(minimum: 190), spacing: 18)]

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 24) {
                    header
                    if library.scores.isEmpty {
                        emptyState
                    } else {
                        grid
                    }
                }
                .padding(28)
            }
            .background(Color(uiColor: .systemGroupedBackground))
            .navigationTitle("SCOREVERSE")
            .navigationDestination(for: ScoreDocument.self) { score in
                ScoreReaderView(
                    score: score,
                    fileURL: library.fileURL(for: score),
                    annotations: library.annotations
                )
                .onAppear { library.markOpened(score) }
            }
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    if library.isImporting {
                        ProgressView()
                    } else {
                        Button { showingImporter = true } label: {
                            Label("Import PDF", systemImage: "plus")
                        }
                    }
                }
            }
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
            .alert("Delete this score?", isPresented: isPresent($scoreToDelete), presenting: scoreToDelete) { score in
                Button("Delete", role: .destructive) { library.delete(score) }
                Button("Cancel", role: .cancel) {}
            } message: { score in
                Text("“\(score.title)” and its annotations will be removed from this iPad.")
            }
        }
        .alert(library.notice?.title ?? "", isPresented: isPresent($library.notice), presenting: library.notice) { _ in
            Button("OK", role: .cancel) {}
        } message: { notice in
            Text(notice.message)
        }
    }

    private func isPresent<Value>(_ value: Binding<Value?>) -> Binding<Bool> {
        Binding(get: { value.wrappedValue != nil }, set: { if !$0 { value.wrappedValue = nil } })
    }

    private var grid: some View {
        LazyVGrid(columns: columns, spacing: 18) {
            ForEach(library.scores) { score in
                NavigationLink(value: score) { ScoreCard(score: score) }
                    .buttonStyle(.plain)
                    .contextMenu {
                        Button(role: .destructive) { scoreToDelete = score } label: {
                            Label("Delete score", systemImage: "trash")
                        }
                    }
            }
        }
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Your Music. Your Scores.\nYour Performance.")
                .font(.system(.largeTitle, design: .rounded, weight: .bold))
            HStack(spacing: 10) {
                Label("\(library.scores.count) scores", systemImage: "music.note.list")
                Label("Stored on this iPad", systemImage: "ipad")
            }
            .font(.footnote.weight(.medium))
            .foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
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
        }
        .frame(minHeight: 320)
    }
}

private struct ScoreCard: View {
    let score: ScoreDocument

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            ZStack {
                RoundedRectangle(cornerRadius: 14)
                    .fill(LinearGradient(
                        colors: [.indigo.opacity(0.75), .blue.opacity(0.25)],
                        startPoint: .topLeading,
                        endPoint: .bottomTrailing
                    ))
                Image(systemName: "doc.richtext")
                    .font(.system(size: 48, weight: .light))
                    .foregroundStyle(.white.opacity(0.9))
                    .accessibilityHidden(true)
            }
            .frame(height: 150)
            Text(score.title)
                .font(.headline)
                .lineLimit(2)
            Text(details)
                .font(.caption)
                .foregroundStyle(.secondary)
        }
        .padding(12)
        .background(Color(uiColor: .secondarySystemGroupedBackground), in: RoundedRectangle(cornerRadius: 18))
        .accessibilityElement(children: .combine)
    }

    private var details: String {
        var parts: [String] = []
        if let pages = score.pageCount { parts.append(pages == 1 ? "1 page" : "\(pages) pages") }
        if let opened = score.lastOpened {
            parts.append("Opened \(opened.formatted(date: .abbreviated, time: .shortened))")
        } else {
            parts.append("Added \(score.dateAdded.formatted(date: .abbreviated, time: .omitted))")
        }
        return parts.joined(separator: " · ")
    }
}
