import SwiftUI

@main
struct SCOREVERSEApp: App {
    @StateObject private var library = ScoreLibraryStore()

    var body: some Scene {
        WindowGroup {
            LibraryView()
                .environmentObject(library)
                .preferredColorScheme(.dark)
        }
    }
}
