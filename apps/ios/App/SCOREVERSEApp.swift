import SwiftUI

@main
struct SCOREVERSEApp: App {
    @StateObject private var library = Self.makeLibrary()
    @AppStorage(SettingsKey.appearance) private var appearance = Appearance.system

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(library)
                .preferredColorScheme(appearance.colorScheme)
        }
    }

    @MainActor
    private static func makeLibrary() -> ScoreLibraryStore {
        #if DEBUG
        if let library = DemoLibrary.makeIfRequested() { return library }
        #endif
        return ScoreLibraryStore()
    }
}
