import ScoreverseCore
import SwiftUI
import UniformTypeIdentifiers

/// Saves the whole library to one file, and brings it back.
struct BackupView: View {
    @EnvironmentObject private var library: ScoreLibraryStore
    @AppStorage(SettingsKey.lastBackup) private var lastBackup = 0.0
    @State private var backup: URL?
    @State private var isSaving = false
    @State private var isChoosing = false
    @State private var isWorking = false

    var body: some View {
        Form {
            Section {
                Button { create() } label: { Label("Create backup", systemImage: "square.and.arrow.up.on.square") }
                if lastBackup > 0 {
                    LabeledContent("Last backup", value: Date(timeIntervalSince1970: lastBackup).formatted(date: .abbreviated, time: .shortened))
                }
            } footer: {
                Text("Saves your scores, drawings, setlists, songs, recordings and practice history in one file. Keep it outside this device, for example in iCloud Drive.")
            }
            Section {
                Button { isChoosing = true } label: { Label("Restore from backup", systemImage: "arrow.counterclockwise") }
            } footer: {
                Text("Adds what is missing from your library. Anything already here stays as it is.")
            }
        }
        .disabled(isWorking)
        .overlay { if isWorking { ProgressView().controlSize(.large) } }
        .navigationTitle("Backup")
        .fileMover(isPresented: $isSaving, file: backup) { result in
            switch result {
            case .success: lastBackup = Date().timeIntervalSince1970
            case .failure(let error): library.notice = .init(title: "Backup not saved", message: error.localizedDescription)
            }
            removeBackup()
        } onCancellation: {
            removeBackup()
        }
        .fileImporter(isPresented: $isChoosing, allowedContentTypes: [.data]) { result in
            switch result {
            case .success(let url): restore(url)
            case .failure(let error): library.notice = .init(title: "Backup not opened", message: error.localizedDescription)
            }
        }
    }

    private func create() {
        isWorking = true
        Task {
            backup = await library.makeBackup()
            isWorking = false
            isSaving = backup != nil
        }
    }

    private func restore(_ url: URL) {
        isWorking = true
        Task {
            await library.restoreBackup(from: url)
            isWorking = false
        }
    }

    /// Clears what is left of the temporary copy after it was moved, or not.
    private func removeBackup() {
        if let backup { try? FileManager.default.removeItem(at: backup.deletingLastPathComponent()) }
        backup = nil
    }
}
