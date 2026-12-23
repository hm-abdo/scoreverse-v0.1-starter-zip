import ScoreverseCore
import SwiftUI

struct PedalSettingsView: View {
    @AppStorage(SettingsKey.pedalMapping) private var stored: String?

    var body: some View {
        Form {
            Section {
                ForEach(PedalKey.allCases) { key in
                    Picker(key.label, selection: command(for: key)) {
                        Text("Nothing").tag(ReaderCommand?.none)
                        ForEach(ReaderCommand.allCases) { Text($0.label).tag(ReaderCommand?.some($0)) }
                    }
                }
            } footer: {
                Text("Pair the pedal in the iPad’s Bluetooth settings. Most pedals send arrow or page keys; the pedal’s manual says which. The same keys work on any keyboard.")
            }
            Button("Restore standard actions") { stored = nil }
        }
        .navigationTitle("Page-turn pedal")
        .navigationBarTitleDisplayMode(.inline)
    }

    private func command(for key: PedalKey) -> Binding<ReaderCommand?> {
        Binding(
            get: { PedalMapping(encoded: stored)[key] },
            set: { command in
                var mapping = PedalMapping(encoded: stored)
                mapping[key] = command
                stored = mapping.encoded
            }
        )
    }
}

private extension PedalKey {
    var label: String {
        switch self {
        case .rightArrow: return "Right arrow"
        case .leftArrow: return "Left arrow"
        case .downArrow: return "Down arrow"
        case .upArrow: return "Up arrow"
        case .pageDown: return "Page down"
        case .pageUp: return "Page up"
        case .space: return "Space"
        case .returnKey: return "Return"
        }
    }
}

private extension ReaderCommand {
    var label: String {
        switch self {
        case .nextPage: return "Next page"
        case .previousPage: return "Previous page"
        case .nextScore: return "Next score"
        case .previousScore: return "Previous score"
        }
    }
}
