import SwiftUI

/// Main navigation. Setlists, Practice and AI Studio get a tab when they work,
/// so the app never shows a screen that does nothing.
struct RootView: View {
    var body: some View {
        TabView {
            LibraryView()
                .tabItem { Label("Library", systemImage: "books.vertical") }
            SettingsView()
                .tabItem { Label("Settings", systemImage: "gearshape") }
        }
    }
}
