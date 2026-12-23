import ScoreverseCore
import SwiftUI

/// Plays the scores of a setlist one after another.
struct PerformanceView: View {
    struct Entry: Identifiable {
        let id: UUID
        let score: ScoreDocument
    }

    let entries: [Entry]
    @EnvironmentObject private var library: ScoreLibraryStore
    @EnvironmentObject private var handsFree: HandsFreeController
    @State private var index = 0
    @State private var startsAtEnd = false
    @State private var isFullScreen = false
    @State private var showsPlayer = false

    var body: some View {
        Group {
            if entries.indices.contains(index) {
                let entry = entries[index]
                ScoreReaderView(
                    score: entry.score,
                    fileURL: library.fileURL(for: entry.score),
                    annotations: library.annotations,
                    isFullScreen: $isFullScreen,
                    showsPlayer: $showsPlayer,
                    startPage: startsAtEnd ? .max : 0,
                    previousTitle: title(at: index - 1),
                    nextTitle: title(at: index + 1),
                    onChangeScore: { offset, startsAtEnd in
                        self.startsAtEnd = startsAtEnd
                        index += offset
                    }
                )
                // A new identity gives each score its own fresh reader.
                .id(entry.id)
            } else {
                ContentUnavailableView("No scores to play", systemImage: "music.note.list")
            }
        }
        // In full screen or while playing along, the music stays lit, however long the piece is.
        .keepsScreenLit(isFullScreen || showsPlayer || handsFree.isOn)
        .onDisappear { handsFree.stop() }
    }

    private func title(at index: Int) -> String? {
        entries.indices.contains(index) ? entries[index].score.title : nil
    }
}

extension View {
    func keepsScreenLit(_ staysLit: Bool) -> some View {
        onChange(of: staysLit) { _, staysLit in UIApplication.shared.isIdleTimerDisabled = staysLit }
            .onDisappear { UIApplication.shared.isIdleTimerDisabled = false }
    }
}
