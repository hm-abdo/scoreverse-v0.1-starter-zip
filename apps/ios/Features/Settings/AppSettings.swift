import SwiftUI

enum SettingsKey {
    static let appearance = "appearance"
    static let drawWithFinger = "drawWithFinger"
    static let pedalMapping = "pedalMapping"
    static let referencePitch = "referencePitch"
    static let tuning = "tuning"
    static let songStyle = "songStyle"
    static let chordInstrument = "chordInstrument"
    static let lastBackup = "lastBackup"
    static let headGesture = "headGesture"
    static let scoreTabs = "scoreTabs"
    static let librarySort = "librarySort"
}

enum Appearance: String, CaseIterable, Identifiable {
    case system, light, dark

    var id: Self { self }

    var label: String {
        switch self {
        case .system: return "Match device"
        case .light: return "Light"
        case .dark: return "Dark"
        }
    }

    var colorScheme: ColorScheme? {
        switch self {
        case .system: return nil
        case .light: return .light
        case .dark: return .dark
        }
    }
}
