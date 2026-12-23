import ScoreverseCore
import SwiftUI

/// How long scores were open, per day and per score.
struct PracticeHistoryView: View {
    @EnvironmentObject private var library: ScoreLibraryStore
    @State private var summary = PracticeSummary(sessions: [])

    var body: some View {
        VStack(spacing: 24) {
            if summary.total == 0 {
                ContentUnavailableView(
                    "No practice yet",
                    systemImage: "clock",
                    description: Text("The time you spend with a score open is counted here.")
                )
            } else {
                HStack(alignment: .top) {
                    figure("Today", Self.format(summary.today))
                    figure("Last 7 days", Self.format(summary.lastSevenDays))
                    figure("Days in a row", "\(summary.streak)")
                }
                VStack(spacing: 12) {
                    ForEach(summary.byScore, id: \.scoreID) { entry in
                        HStack {
                            VStack(alignment: .leading) {
                                Text(library.score(entry.scoreID)?.title ?? "")
                                Text("Last played \(entry.last.formatted(date: .abbreviated, time: .omitted))")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                            }
                            Spacer()
                            Text(Self.format(entry.seconds)).monospacedDigit().foregroundStyle(.secondary)
                        }
                        .accessibilityElement(children: .combine)
                        Divider()
                    }
                }
                Text("Counts the time a score is open on the screen.").font(.footnote).foregroundStyle(.secondary)
            }
        }
        .onAppear { summary = library.practiceSummary() }
    }

    private func figure(_ label: String, _ value: String) -> some View {
        VStack(spacing: 4) {
            Text(value).font(.title.bold()).monospacedDigit().lineLimit(1).minimumScaleFactor(0.5)
            Text(label).font(.caption).foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .combine)
    }

    static func format(_ seconds: Double) -> String {
        let minutes = Int((seconds / 60).rounded())
        return minutes >= 60 ? "\(minutes / 60) h \(minutes % 60) min" : "\(max(minutes, seconds > 0 ? 1 : 0)) min"
    }
}
