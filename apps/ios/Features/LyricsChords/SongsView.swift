import ScoreverseCore
import SwiftUI
import UniformTypeIdentifiers

struct SongsView: View {
    @EnvironmentObject private var library: ScoreLibraryStore
    @State private var path: [UUID] = []
    @State private var search = ""
    @State private var isNaming = false
    @State private var name = ""
    @State private var isImporting = false
    @State private var deleting: Song?

    /// Plain text, and the usual endings of ChordPro files.
    private static let importTypes: [UTType] = [.plainText] + ["cho", "chopro", "chordpro", "crd", "pro"]
        .compactMap { UTType(filenameExtension: $0) }

    private var songs: [Song] {
        library.songs.filter { $0.matches(search) }
            .sorted { $0.title.localizedStandardCompare($1.title) == .orderedAscending }
    }

    var body: some View {
        NavigationStack(path: $path) {
            List(songs) { song in
                NavigationLink(value: song.id) {
                    VStack(alignment: .leading) {
                        Text(song.title).font(.headline)
                        if !song.artist.isEmpty {
                            Text(song.artist).font(.subheadline).foregroundStyle(.secondary)
                        }
                    }
                }
                .swipeActions { Button("Delete") { deleting = song }.tint(.red) }
                .contextMenu {
                    Button(role: .destructive) { deleting = song } label: { Label("Delete", systemImage: "trash") }
                }
            }
            .searchable(text: $search, prompt: "Title, artist or lyrics")
            .overlay {
                if library.songs.isEmpty {
                    ContentUnavailableView(
                        "No songs yet",
                        systemImage: "music.mic",
                        description: Text("Tap + to write a song, or import a ChordPro or text file.")
                    )
                } else if songs.isEmpty {
                    ContentUnavailableView.search(text: search)
                }
            }
            .navigationTitle("Songs")
            .navigationDestination(for: UUID.self) { id in
                if let song = library.song(id) { SongView(song: song) }
            }
            .toolbar {
                Menu {
                    Button {
                        name = ""
                        isNaming = true
                    } label: { Label("New song", systemImage: "square.and.pencil") }
                    Button { isImporting = true } label: { Label("Import file", systemImage: "square.and.arrow.down") }
                } label: { Label("Add song", systemImage: "plus") }
            }
            .alert("New song", isPresented: $isNaming) {
                TextField("Title", text: $name)
                Button("Create", action: create)
                Button("Cancel", role: .cancel) {}
            }
            .alert("Delete this song?", isPresented: .isPresent($deleting), presenting: deleting) { song in
                Button("Delete", role: .destructive) { library.deleteSong(song) }
                Button("Cancel", role: .cancel) {}
            } message: { song in
                Text("“\(song.title)” will be removed from this device.")
            }
            .fileImporter(isPresented: $isImporting, allowedContentTypes: Self.importTypes, allowsMultipleSelection: true) { result in
                switch result {
                case .success(let urls): library.importSongs(from: urls)
                case .failure(let error): library.notice = .init(title: "Import failed", message: error.localizedDescription)
                }
            }
        }
    }

    private func create() {
        let title = name.trimmingCharacters(in: .whitespacesAndNewlines)
        let song = Song(body: SongText.setting("title", to: title.isEmpty ? "New song" : title, in: ""))
        library.save(song)
        if library.song(song.id) != nil { path = [song.id] }
    }
}
