import ScoreverseCore
import SwiftUI

struct SetlistDetailView: View {
    let setlistID: UUID
    @EnvironmentObject private var library: ScoreLibraryStore
    @State private var name = ""
    @State private var notes = ""
    @State private var isAdding = false
    @State private var isPlaying = false

    private var setlist: Setlist? { library.setlist(setlistID) }

    /// The scores that can be played, in order.
    private var entries: [PerformanceView.Entry] {
        (setlist?.items ?? []).compactMap { item in
            library.score(item.scoreID).map { .init(id: item.id, score: $0) }
        }
    }

    var body: some View {
        List {
            Section {
                Button { isPlaying = true } label: { Label("Start", systemImage: "play.fill") }
                    .disabled(entries.isEmpty)
            }
            Section("Scores") {
                ForEach(entries) { entry in
                    VStack(alignment: .leading) {
                        Text(entry.score.title)
                        if !entry.score.composer.isEmpty {
                            Text(entry.score.composer).font(.subheadline).foregroundStyle(.secondary)
                        }
                    }
                }
                .onMove { from, to in
                    var order = entries.map(\.id)
                    order.move(fromOffsets: from, toOffset: to)
                    update { setlist in
                        // Items whose PDF is missing are not listed; keep them, at the end.
                        setlist.items.sort {
                            (order.firstIndex(of: $0.id) ?? .max) < (order.firstIndex(of: $1.id) ?? .max)
                        }
                    }
                }
                .onDelete { offsets in
                    let removed = Set(offsets.map { entries[$0].id })
                    update { $0.items.removeAll { removed.contains($0.id) } }
                }
                Button { isAdding = true } label: { Label("Add scores", systemImage: "plus") }
            }
            Section("Concert and rehearsal notes") {
                TextField("Notes", text: $notes, axis: .vertical).lineLimit(3...12)
            }
            Section("Name") {
                TextField("Name", text: $name)
            }
        }
        .navigationTitle(setlist?.name ?? "")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { EditButton() }
        .navigationDestination(isPresented: $isPlaying) { PerformanceView(entries: entries) }
        .sheet(isPresented: $isAdding) {
            ScorePicker { ids in
                update { $0.items += ids.map { Setlist.Item(scoreID: $0) } }
            }
        }
        .onAppear {
            name = setlist?.name ?? ""
            notes = setlist?.notes ?? ""
        }
        // Text is saved shortly after typing stops, and at once when leaving.
        .task(id: [name, notes]) {
            try? await Task.sleep(for: .seconds(1))
            if !Task.isCancelled { saveText() }
        }
        .onDisappear(perform: saveText)
    }

    private func saveText() {
        guard let setlist else { return }
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        let newName = trimmed.isEmpty ? setlist.name : trimmed
        guard newName != setlist.name || notes != setlist.notes else { return }
        update {
            $0.name = newName
            $0.notes = notes
        }
    }

    private func update(_ change: (inout Setlist) -> Void) {
        guard var setlist else { return }
        change(&setlist)
        library.save(setlist)
    }
}

/// Lets the user tap scores in the order they should be played.
private struct ScorePicker: View {
    let onAdd: ([UUID]) -> Void
    @EnvironmentObject private var library: ScoreLibraryStore
    @Environment(\.dismiss) private var dismiss
    @State private var query = LibraryQuery()
    @State private var chosen: [UUID] = []

    private var scores: [ScoreDocument] {
        var query = query
        query.sort = .title
        return query.apply(to: library.scores, collections: [])
    }

    var body: some View {
        NavigationStack {
            List(scores) { score in
                Button { toggle(score.id) } label: {
                    HStack {
                        VStack(alignment: .leading) {
                            Text(score.title)
                            Text(score.composer).font(.subheadline).foregroundStyle(.secondary)
                        }
                        Spacer()
                        if let position = chosen.firstIndex(of: score.id) {
                            Text("\(position + 1)")
                                .font(.headline)
                                .foregroundStyle(.white)
                                .frame(minWidth: 28, minHeight: 28)
                                .background(Color.accentColor, in: Circle())
                        }
                    }
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(chosen.contains(score.id) ? .isSelected : [])
            }
            .searchable(text: $query.text)
            .navigationTitle("Add scores")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Add \(chosen.count)") {
                        onAdd(chosen)
                        dismiss()
                    }
                    .disabled(chosen.isEmpty)
                }
            }
        }
    }

    private func toggle(_ id: UUID) {
        if let index = chosen.firstIndex(of: id) { chosen.remove(at: index) } else { chosen.append(id) }
    }
}
