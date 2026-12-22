import ScoreverseCore
import SwiftUI

struct ScoreDetailsView: View {
    @EnvironmentObject private var library: ScoreLibraryStore
    @Environment(\.dismiss) private var dismiss
    @State private var score: ScoreDocument
    @State private var collectionIDs: Set<UUID> = []

    init(score: ScoreDocument) {
        _score = State(initialValue: score)
    }

    private var title: String { score.title.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        NavigationStack {
            Form {
                Section("Score") {
                    TextField("Title", text: $score.title)
                    TextField("Composer", text: $score.composer)
                    TextField("Arranger", text: $score.arranger)
                    TextField("Instrument", text: $score.instrument)
                    TextField("Key, for example D minor", text: $score.musicalKey)
                    Picker("Difficulty", selection: $score.difficulty) {
                        Text("Not set").tag(Int?.none)
                        ForEach(1...5, id: \.self) { Text("Level \($0)").tag(Int?.some($0)) }
                    }
                    Toggle("Favorite", isOn: $score.isFavorite)
                }
                Section("Collections") {
                    if library.collections.isEmpty {
                        Text("Create a collection with the + button above your library.")
                            .foregroundStyle(.secondary)
                    }
                    ForEach(library.collections) { collection in
                        Toggle(collection.name, isOn: Binding(
                            get: { collectionIDs.contains(collection.id) },
                            set: { if $0 { collectionIDs.insert(collection.id) } else { collectionIDs.remove(collection.id) } }
                        ))
                    }
                }
            }
            .navigationTitle("Details")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        score.title = title
                        library.saveDetails(score, collectionIDs: collectionIDs)
                        dismiss()
                    }
                    .disabled(title.isEmpty)
                }
            }
        }
        .onAppear {
            collectionIDs = Set(library.collections.filter { $0.scoreIDs.contains(score.id) }.map(\.id))
        }
    }
}
