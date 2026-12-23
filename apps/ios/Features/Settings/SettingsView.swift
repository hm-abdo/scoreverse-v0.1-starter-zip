import SwiftUI

struct SettingsView: View {
    @EnvironmentObject private var library: ScoreLibraryStore
    @AppStorage(SettingsKey.appearance) private var appearance = Appearance.system
    @AppStorage(SettingsKey.drawWithFinger) private var drawWithFinger = true

    private var version: String {
        Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "–"
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("Appearance") {
                    Picker("Theme", selection: $appearance) {
                        ForEach(Appearance.allCases) { Text($0.label).tag($0) }
                    }
                }
                Section {
                    Toggle("Draw with finger", isOn: $drawWithFinger)
                } header: {
                    Text("Annotations")
                } footer: {
                    Text("Turn this off if you use Apple Pencil: your finger then scrolls the score while you annotate.")
                }
                Section {
                    NavigationLink("Page-turn pedal") { PedalSettingsView() }
                    NavigationLink("Hands-free page turns") { HandsFreeSettingsView() }
                }
                Section {
                    NavigationLink("Backup") { BackupView() }
                }
                Section("About") {
                    LabeledContent("Scores on this device", value: "\(library.scores.count)")
                    LabeledContent("Version", value: version)
                }
            }
            .navigationTitle("Settings")
        }
    }
}
