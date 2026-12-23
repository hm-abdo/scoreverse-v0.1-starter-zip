import SwiftUI

struct PracticeView: View {
    private enum Tool: String, CaseIterable, Identifiable {
        case metronome = "Metronome"
        case tuner = "Tuner"
        case history = "History"
        var id: Self { self }
    }

    @State private var tool = Tool.metronome

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 28) {
                    Picker("Tool", selection: $tool) {
                        ForEach(Tool.allCases) { Text($0.rawValue).tag($0) }
                    }
                    .pickerStyle(.segmented)
                    switch tool {
                    case .metronome: MetronomeView()
                    case .tuner: TunerView()
                    case .history: PracticeHistoryView()
                    }
                }
                .padding()
                .frame(maxWidth: 560)
                .frame(maxWidth: .infinity)
            }
            .navigationTitle("Practice")
        }
    }
}
