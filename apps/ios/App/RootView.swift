import SwiftUI

/// Main navigation. AI Studio gets a tab when it works, so the app never
/// shows a screen that does nothing.
struct RootView: View {
    var body: some View {
        TabView {
            LibraryView()
                .tabItem { Label("Library", systemImage: "books.vertical") }
            SetlistsView()
                .tabItem { Label("Setlists", systemImage: "music.note.list") }
            PracticeView()
                .tabItem { Label("Practice", systemImage: "metronome") }
            SettingsView()
                .tabItem { Label("Settings", systemImage: "gearshape") }
        }
    }
}
