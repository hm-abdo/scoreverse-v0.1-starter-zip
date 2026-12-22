import SwiftUI

@main
struct SCOREVERSEApp: App {
    @StateObject private var library = ScoreLibraryStore()
    @AppStorage(SettingsKey.appearance) private var appearance = Appearance.system

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(library)
                .preferredColorScheme(appearance.colorScheme)
        }
    }
}
