import SwiftUI
import UIKit

/// How song sheets look, on screen and in print. One choice for all songs.
struct SongStyle: Equatable, Codable {
    enum Typeface: String, CaseIterable, Identifiable, Codable {
        case standard, rounded, serif, monospaced
        var id: Self { self }
        var label: String { rawValue.capitalized }
        var design: Font.Design {
            switch self {
            case .standard: return .default
            case .rounded: return .rounded
            case .serif: return .serif
            case .monospaced: return .monospaced
            }
        }
        var uiDesign: UIFontDescriptor.SystemDesign {
            switch self {
            case .standard: return .default
            case .rounded: return .rounded
            case .serif: return .serif
            case .monospaced: return .monospaced
            }
        }
    }

    enum ChordColor: String, CaseIterable, Identifiable, Codable {
        case blue, red, green, orange, purple, black
        var id: Self { self }
        var label: String { self == .black ? "Same as text" : rawValue.capitalized }
        var color: Color { self == .black ? .primary : Color(uiColor: uiColor) }
        var uiColor: UIColor {
            switch self {
            case .blue: return .systemBlue
            case .red: return .systemRed
            case .green: return .systemGreen
            case .orange: return .systemOrange
            case .purple: return .systemPurple
            case .black: return .black
            }
        }
    }

    var typeface = Typeface.standard
    var size = 20.0
    var chordColor = ChordColor.blue
    var lineSpacing = 6.0
    var hasTwoColumns = false

    /// For the settings store. Unreadable text gives the standard style.
    init(encoded: String?) {
        if let data = encoded?.data(using: .utf8), let style = try? JSONDecoder().decode(Self.self, from: data) {
            self = style
        }
    }

    var encoded: String {
        (try? JSONEncoder().encode(self)).map { String(decoding: $0, as: UTF8.self) } ?? ""
    }

    func font(bold: Bool = false, scale: Double = 1) -> Font {
        .system(size: size * scale, weight: bold ? .bold : .regular, design: typeface.design)
    }

    func uiFont(size: Double, bold: Bool = false) -> UIFont {
        let font = UIFont.systemFont(ofSize: size, weight: bold ? .bold : .regular)
        return font.fontDescriptor.withDesign(typeface.uiDesign).map { UIFont(descriptor: $0, size: size) } ?? font
    }
}

struct SongStyleView: View {
    @Binding var style: SongStyle

    var body: some View {
        Form {
            Picker("Font", selection: $style.typeface) {
                ForEach(SongStyle.Typeface.allCases) { Text($0.label).tag($0) }
            }
            Picker("Chord color", selection: $style.chordColor) {
                ForEach(SongStyle.ChordColor.allCases) { Text($0.label).tag($0) }
            }
            Stepper("Text size: \(Int(style.size))", value: $style.size, in: 12...44, step: 2)
            Stepper("Line spacing: \(Int(style.lineSpacing))", value: $style.lineSpacing, in: 0...30, step: 2)
            Toggle("Two columns", isOn: $style.hasTwoColumns)
        }
        .frame(minWidth: 340, minHeight: 320)
        .presentationDetents([.medium])
    }
}
