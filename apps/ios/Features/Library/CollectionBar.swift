import ScoreverseCore
import SwiftUI

/// The row of filters above the library: All, Favorites and each collection.
struct CollectionBar: View {
    @EnvironmentObject private var library: ScoreLibraryStore
    @Binding var scope: LibraryQuery.Scope
    @State private var isNaming = false
    @State private var renaming: ScoreCollection?
    @State private var deleting: ScoreCollection?
    @State private var name = ""

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack {
                chip("All", .all)
                chip("Favorites", .favorites)
                ForEach(library.collections) { collection in
                    chip(collection.name, .collection(collection.id))
                        .contextMenu {
                            Button { edit(collection) } label: { Label("Rename", systemImage: "pencil") }
                            Button(role: .destructive) { deleting = collection } label: {
                                Label("Delete collection", systemImage: "trash")
                            }
                        }
                }
                Button { edit(nil) } label: { Label("New collection", systemImage: "plus") }
                    .labelStyle(.iconOnly)
                    .buttonStyle(.bordered)
                    .buttonBorderShape(.capsule)
            }
        }
        .alert(renaming == nil ? "New collection" : "Rename collection", isPresented: $isNaming) {
            TextField("Name", text: $name)
            Button("Save", action: save)
            Button("Cancel", role: .cancel) {}
        }
        .alert("Delete this collection?", isPresented: .isPresent($deleting), presenting: deleting) { collection in
            Button("Delete", role: .destructive) {
                if scope == .collection(collection.id) { scope = .all }
                library.deleteCollection(collection)
            }
            Button("Cancel", role: .cancel) {}
        } message: { collection in
            Text("The scores in “\(collection.name)” stay in your library.")
        }
    }

    @ViewBuilder
    private func chip(_ title: String, _ value: LibraryQuery.Scope) -> some View {
        let isSelected = scope == value
        Button(title) { scope = value }
            .buttonStyle(.bordered)
            .buttonBorderShape(.capsule)
            .tint(isSelected ? .accentColor : .secondary)
            .fontWeight(isSelected ? .semibold : .regular)
            .accessibilityAddTraits(isSelected ? .isSelected : [])
    }

    private func edit(_ collection: ScoreCollection?) {
        renaming = collection
        name = collection?.name ?? ""
        isNaming = true
    }

    private func save() {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        if let renaming {
            library.renameCollection(renaming, to: trimmed)
        } else {
            library.createCollection(named: trimmed)
        }
    }
}
