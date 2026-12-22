import SwiftUI
import UniformTypeIdentifiers

struct LibraryView: View {
    @EnvironmentObject private var library: ScoreLibraryStore
    @State private var showingImporter = false
    @State private var importError: String?

    private let columns = [GridItem(.adaptive(minimum: 190), spacing: 18)]

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 24) {
                    header
                    if library.scores.isEmpty {
                        emptyState
                    } else {
                        LazyVGrid(columns: columns, spacing: 18) {
                            ForEach(library.scores) { score in
                                NavigationLink {
                                    ScoreReaderView(score: score)
                                        .onAppear { library.markOpened(score) }
                                } label: {
                                    ScoreCard(score: score)
                                }
                                .buttonStyle(.plain)
                                .contextMenu {
                                    Button("Delete score", role: .destructive) {
                                        library.delete(score)
                                    }
                                }
                            }
                        }
                    }
                }
                .padding(28)
            }
            .background(Color(red: 0.045, green: 0.055, blue: 0.085))
            .navigationTitle("SCOREVERSE")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { showingImporter = true } label: {
                        Label("Import PDF", systemImage: "plus")
                    }
                    .buttonStyle(.borderedProminent)
                }
            }
            .fileImporter(isPresented: $showingImporter, allowedContentTypes: [.pdf], allowsMultipleSelection: true) { result in
                do {
                    for url in try result.get() { try library.importPDF(from: url) }
                } catch {
                    importError = error.localizedDescription
                }
            }
            .alert("Import failed", isPresented: Binding(get: { importError != nil }, set: { if !$0 { importError = nil } })) {
                Button("OK", role: .cancel) { importError = nil }
            } message: {
                Text(importError ?? "Unknown error")
            }
        }
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("YOUR MUSIC,\nONE SPACE.")
                .font(.system(size: 38, weight: .bold, design: .rounded))
                .tracking(-1.2)
            Text("Your scores, setlists and practice workspace.")
                .font(.title3)
                .foregroundStyle(.secondary)
            HStack(spacing: 10) {
                Label("\(library.scores.count) scores", systemImage: "music.note.list")
                Text("•")
                Label("Stored on this iPad", systemImage: "ipad")
            }
            .font(.footnote.weight(.medium))
            .foregroundStyle(.secondary)
            .padding(.top, 5)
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
                    .fill(LinearGradient(colors: [Color.indigo.opacity(0.75), Color.blue.opacity(0.25)], startPoint: .topLeading, endPoint: .bottomTrailing))
                Image(systemName: "doc.richtext")
                    .font(.system(size: 48, weight: .light))
                    .foregroundStyle(.white.opacity(0.9))
            }
            .frame(height: 150)
            Text(score.title)
                .font(.headline)
                .foregroundStyle(.primary)
                .lineLimit(2)
            Text(score.lastOpened.map { "Opened \($0.formatted(date: .abbreviated, time: .shortened))" } ?? "Added \(score.dateAdded.formatted(date: .abbreviated, time: .omitted))")
                .font(.caption)
                .foregroundStyle(.secondary)
        }
        .padding(12)
        .background(Color.white.opacity(0.055), in: RoundedRectangle(cornerRadius: 18))
    }
}
