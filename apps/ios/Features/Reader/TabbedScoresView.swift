import ScoreverseCore
import SwiftUI

/// A score opened from the library, with further scores in tabs beside it.
/// Only the score in front is loaded, so many tabs cost no more memory than one.
struct TabbedScoresView: View {
    @EnvironmentObject private var library: ScoreLibraryStore
    @EnvironmentObject private var handsFree: HandsFreeController
    @AppStorage(SettingsKey.scoreTabs) private var stored: String?
    @State private var tabs: ScoreTabs
    @State private var isFullScreen = false
    @State private var showsPlayer = false
    @State private var isChoosing = false

    init(opening id: UUID, existing: Set<UUID>) {
        var tabs = ScoreTabs(encoded: UserDefaults.standard.string(forKey: SettingsKey.scoreTabs))
        tabs.keepOnly(existing)
        tabs.open(id)
        _tabs = State(initialValue: tabs)
    }

    var body: some View {
        VStack(spacing: 0) {
            if tabs.tabs.count > 1, !isFullScreen { strip }
            if let tab = tabs.selected, let score = library.score(tab.id) {
                ScoreReaderView(
                    score: score,
                    fileURL: library.fileURL(for: score),
                    annotations: library.annotations,
                    isFullScreen: $isFullScreen,
                    showsPlayer: $showsPlayer,
                    startPage: tab.pageIndex,
                    isCovered: isChoosing,
                    onPageChange: { tabs.setPage($0, for: score.id) },
                    onOpenAnother: { isChoosing = true }
                )
                // A new identity gives each score its own fresh reader.
                .id(score.id)
            }
        }
        .keepsScreenLit(isFullScreen || showsPlayer || handsFree.isOn)
        .onDisappear { handsFree.stop() }
        .onAppear { stored = tabs.encoded }
        .onChange(of: tabs) { _, tabs in stored = tabs.encoded }
        .sheet(isPresented: $isChoosing) {
            ScoreChooser(openIDs: Set(tabs.tabs.map(\.id))) { tabs.add($0) }
        }
    }

    private var strip: some View {
        ScrollViewReader { proxy in
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 6) {
                    ForEach(tabs.tabs) { tab in
                        if let score = library.score(tab.id) { button(for: score).id(tab.id) }
                    }
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 6)
            }
            .onAppear { if let id = tabs.selectedID { proxy.scrollTo(id) } }
            .onChange(of: tabs.selectedID) { _, id in
                if let id { withAnimation { proxy.scrollTo(id) } }
            }
        }
        .fixedSize(horizontal: false, vertical: true)
        .background(.bar)
    }

    private func button(for score: ScoreDocument) -> some View {
        let isSelected = score.id == tabs.selectedID
        return HStack(spacing: 0) {
            Button { tabs.add(score.id) } label: {
                Text(score.title)
                    .fontWeight(isSelected ? .semibold : .regular)
                    .lineLimit(1)
                    .frame(maxWidth: 200)
                    .padding(.leading, 12)
                    .frame(height: 36)
                    .contentShape(Rectangle())
            }
            .accessibilityLabel("Tab \(score.title)")
            .accessibilityAddTraits(isSelected ? .isSelected : [])
            Button { tabs.close(score.id) } label: {
                Image(systemName: "xmark").font(.caption).frame(width: 36, height: 36).contentShape(Rectangle())
            }
            .accessibilityLabel("Close \(score.title)")
        }
        .buttonStyle(.plain)
        .background(isSelected ? Color.accentColor.opacity(0.18) : Color.secondary.opacity(0.1), in: Capsule())
    }
}

/// Picks one score to open in a new tab.
private struct ScoreChooser: View {
    let openIDs: Set<UUID>
    let onChoose: (UUID) -> Void
    @EnvironmentObject private var library: ScoreLibraryStore
    @Environment(\.dismiss) private var dismiss
    @State private var query = LibraryQuery()

    private var scores: [ScoreDocument] {
        var query = query
        query.sort = .title
        return query.apply(to: library.scores, collections: []).filter { !openIDs.contains($0.id) }
    }

    var body: some View {
        NavigationStack {
            List(scores) { score in
                Button {
                    onChoose(score.id)
                    dismiss()
                } label: {
                    VStack(alignment: .leading) {
                        Text(score.title)
                        if !score.composer.isEmpty {
                            Text(score.composer).font(.subheadline).foregroundStyle(.secondary)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }
            .overlay {
                if scores.isEmpty {
                    if query.text.isEmpty {
                        ContentUnavailableView("Every score is already open", systemImage: "square.on.square")
                    } else {
                        ContentUnavailableView.search(text: query.text)
                    }
                }
            }
            .searchable(text: $query.text)
            .navigationTitle("Open score")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
        }
    }
}
