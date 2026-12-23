import ScoreverseCore
import SwiftUI

struct SetlistsView: View {
    @EnvironmentObject private var library: ScoreLibraryStore
    @State private var isNaming = false
    @State private var name = ""
    @State private var deleting: Setlist?

    var body: some View {
        NavigationStack {
            List(library.setlists) { setlist in
                NavigationLink(value: setlist.id) {
                    VStack(alignment: .leading) {
                        Text(setlist.name).font(.headline)
                        Text(setlist.items.count == 1 ? "1 score" : "\(setlist.items.count) scores")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    }
                }
                .swipeActions {
                    Button("Delete") { deleting = setlist }.tint(.red)
                    Button("Duplicate") { duplicate(setlist) }
                }
                .contextMenu {
                    Button { duplicate(setlist) } label: { Label("Duplicate", systemImage: "plus.square.on.square") }
                    Button(role: .destructive) { deleting = setlist } label: { Label("Delete", systemImage: "trash") }
                }
            }
            .overlay {
                if library.setlists.isEmpty {
                    ContentUnavailableView(
                        "No setlists yet",
                        systemImage: "music.note.list",
                        description: Text("Tap + to put scores in order for a concert or rehearsal.")
                    )
                }
            }
            .navigationTitle("Setlists")
            .navigationDestination(for: UUID.self) { SetlistDetailView(setlistID: $0) }
            .toolbar {
                Button {
                    name = ""
                    isNaming = true
                } label: { Label("New setlist", systemImage: "plus") }
            }
            .alert("New setlist", isPresented: $isNaming) {
                TextField("Name", text: $name)
                Button("Save") {
                    let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
                    if !trimmed.isEmpty { library.save(Setlist(name: trimmed)) }
                }
                Button("Cancel", role: .cancel) {}
            }
            .alert("Delete this setlist?", isPresented: .isPresent($deleting), presenting: deleting) { setlist in
                Button("Delete", role: .destructive) { library.deleteSetlist(setlist) }
                Button("Cancel", role: .cancel) {}
            } message: { setlist in
                Text("The scores in “\(setlist.name)” stay in your library.")
            }
        }
    }

    private func duplicate(_ setlist: Setlist) {
        library.save(setlist.copy(named: "\(setlist.name) copy"))
    }
}
