import SwiftUI

/// Main navigation. AI Studio gets a tab when it works, so the app never
/// shows a screen that does nothing.
struct RootView: View {
    @EnvironmentObject private var library: ScoreLibraryStore
    @EnvironmentObject private var handsFree: HandsFreeController

    var body: some View {
        TabView {
            LibraryView()
                .tabItem { Label("Library", systemImage: "books.vertical") }
            SetlistsView()
                .tabItem { Label("Setlists", systemImage: "music.note.list") }
            SongsView()
                .tabItem { Label("Songs", systemImage: "music.mic") }
            PracticeView()
                .tabItem { Label("Practice", systemImage: "metronome") }
            SettingsView()
                .tabItem { Label("Settings", systemImage: "gearshape") }
        }
        .onChange(of: handsFree.status) { _, status in
            // The setup screen explains problems itself.
            if case .failed(let message) = status, handsFree.setupStep == nil {
                library.notice = .init(title: "Hands-free is off", message: message)
            }
        }
        .alert(library.notice?.title ?? "", isPresented: .isPresent($library.notice), presenting: library.notice) { _ in
            Button("OK", role: .cancel) {}
        } message: { notice in
            Text(notice.message)
        }
    }
}
