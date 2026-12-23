import Foundation

/// A note name such as F♯ or B♭, without an octave.
public struct NoteName: Hashable, Sendable {
    private static let letters: [Character] = ["C", "D", "E", "F", "G", "A", "B"]
    private static let naturals = [0, 2, 4, 5, 7, 9, 11]

    /// 0 for C to 6 for B.
    let letter: Int
    /// -1 for flat, +1 for sharp.
    let accidental: Int

    /// 0 for C to 11 for B; the same for F♯ and G♭.
    public var pitchClass: Int { (Self.naturals[letter] + accidental + 12) % 12 }
    public var text: String { String(Self.letters[letter]) + ["bb", "b", "", "#", "##"][accidental + 2] }

    init(letter: Int, accidental: Int) {
        self.letter = letter
        self.accidental = accidental
    }

    /// Reads a note from the start of the text and removes it.
    init?(readingFrom text: inout Substring) {
        guard let first = text.first, let letter = Self.letters.firstIndex(of: first) else { return nil }
        text.removeFirst()
        var accidental = 0
        if let sign = text.first {
            if sign == "#" || sign == "♯" { accidental = 1 }
            if sign == "b" || sign == "♭" { accidental = -1 }
        }
        if accidental != 0 { text.removeFirst() }
        self.init(letter: letter, accidental: accidental)
    }

    init(pitchClass: Int, prefersFlats: Bool) {
        let sharps = [(0, 0), (0, 1), (1, 0), (1, 1), (2, 0), (3, 0), (3, 1), (4, 0), (4, 1), (5, 0), (5, 1), (6, 0)]
        let flats = [(0, 0), (1, -1), (1, 0), (2, -1), (2, 0), (3, 0), (4, -1), (4, 0), (5, -1), (5, 0), (6, -1), (6, 0)]
        let (letter, accidental) = (prefersFlats ? flats : sharps)[pitchClass]
        self.init(letter: letter, accidental: accidental)
    }
}

/// A chord symbol: root, quality and optional bass note, as in F♯m7/C♯.
public struct Chord: Hashable, Sendable {
    public var root: NoteName
    /// Everything between the root and the bass, exactly as written.
    public var suffix: String
    public var bass: NoteName?

    /// Nil when the text is not a chord, for example "N.C." or a word.
    public init?(_ text: String) {
        let parts = text.split(separator: "/", omittingEmptySubsequences: false)
        guard let main = parts.first else { return nil }
        var rest = main
        guard let root = NoteName(readingFrom: &rest) else { return nil }
        self.root = root
        var suffix = String(rest)
        if parts.count > 1 {
            var last = parts[parts.count - 1]
            if parts.count == 2, let bass = NoteName(readingFrom: &last), last.isEmpty {
                self.bass = bass
            } else if text.hasSuffix("6/9") {
                suffix += "/9"
            } else {
                return nil
            }
        }
        guard Self.isQuality(suffix) else { return nil }
        self.suffix = suffix
    }

    public init(root: NoteName, suffix: String, bass: NoteName? = nil) {
        self.root = root
        self.suffix = suffix
        self.bass = bass
    }

    public var text: String { root.text + suffix + (bass.map { "/" + $0.text } ?? "") }
    /// With proper musical signs, for display.
    public var displayText: String { Self.display(text) }

    /// Replaces # and b by ♯ and ♭ where they are accidentals.
    public static func display(_ text: String) -> String {
        guard Chord(text) != nil else { return text }
        var result = ""
        for character in text {
            let previous = result.last
            switch character {
            case "#": result.append("♯")
            case "b" where previous != nil: result.append("♭")
            default: result.append(character)
            }
        }
        return result
    }

    private static func isQuality(_ suffix: String) -> Bool {
        var rest = Substring(suffix)
        let words = ["maj", "min", "dim", "aug", "sus", "add", "alt", "omit", "no", "m", "M"]
        while let first = rest.first {
            if let word = words.first(where: rest.hasPrefix) {
                rest = rest.dropFirst(word.count)
            } else if first.isASCII && first.isNumber || "#b♯♭+-°øΔ^()/,".contains(first) {
                rest = rest.dropFirst()
            } else {
                return false
            }
        }
        return true
    }

    // MARK: Notes in the chord

    private static let qualities: [String: [Int]] = [
        "": [0, 4, 7], "maj": [0, 4, 7], "M": [0, 4, 7],
        "m": [0, 3, 7], "min": [0, 3, 7], "-": [0, 3, 7],
        "5": [0, 7], "6": [0, 4, 7, 9], "m6": [0, 3, 7, 9], "6/9": [0, 4, 7, 9, 2], "69": [0, 4, 7, 9, 2],
        "7": [0, 4, 7, 10], "maj7": [0, 4, 7, 11], "M7": [0, 4, 7, 11], "Δ": [0, 4, 7, 11], "Δ7": [0, 4, 7, 11],
        "m7": [0, 3, 7, 10], "min7": [0, 3, 7, 10], "-7": [0, 3, 7, 10],
        "mmaj7": [0, 3, 7, 11], "mM7": [0, 3, 7, 11], "m(maj7)": [0, 3, 7, 11],
        "dim": [0, 3, 6], "°": [0, 3, 6], "dim7": [0, 3, 6, 9], "°7": [0, 3, 6, 9],
        "m7b5": [0, 3, 6, 10], "ø": [0, 3, 6, 10], "ø7": [0, 3, 6, 10],
        "aug": [0, 4, 8], "+": [0, 4, 8], "7#5": [0, 4, 8, 10], "aug7": [0, 4, 8, 10], "+7": [0, 4, 8, 10],
        "sus": [0, 5, 7], "sus4": [0, 5, 7], "sus2": [0, 2, 7], "7sus4": [0, 5, 7, 10], "7sus": [0, 5, 7, 10],
        "add9": [0, 4, 7, 2], "madd9": [0, 3, 7, 2],
        "9": [0, 4, 7, 10, 2], "m9": [0, 3, 7, 10, 2], "maj9": [0, 4, 7, 11, 2], "9sus4": [0, 5, 7, 10, 2],
        "7b9": [0, 4, 7, 10, 1], "7#9": [0, 4, 7, 10, 3], "7b5": [0, 4, 6, 10],
        "11": [0, 4, 7, 10, 2, 5], "m11": [0, 3, 7, 10, 2, 5], "13": [0, 4, 7, 10, 2, 9]
    ]

    /// Common qualities to offer when choosing a chord.
    public static let commonSuffixes = ["", "m", "7", "m7", "maj7", "sus4", "sus2", "add9", "6", "m6", "9", "dim", "dim7", "m7b5", "aug"]

    /// Semitones above the root, or nil when this quality is not known.
    var intervals: [Int]? {
        Self.qualities[suffix.replacingOccurrences(of: "♭", with: "b").replacingOccurrences(of: "♯", with: "#")]
    }

    /// Pitch classes of the chord's notes, root first, bass included.
    public var pitchClasses: [Int]? {
        intervals.map { intervals in
            let notes = intervals.map { (root.pitchClass + $0) % 12 }
            guard let bass, !notes.contains(bass.pitchClass) else { return notes }
            return notes + [bass.pitchClass]
        }
    }
}

/// Moves chords to another key and picks the right names: E♭ in B♭ major, D♯ in B major.
public struct Transposer: Sendable {
    public let semitones: Int
    private let letterShift: Int?
    private let prefersFlats: Bool
    /// The new key, if the old one was known.
    public let key: String?

    /// `key` is written as in "G" or "F#m".
    public init(semitones: Int, from key: String?) {
        self.semitones = semitones
        guard let key, var tonic = Chord(key.trimmingCharacters(in: .whitespaces).components(separatedBy: " ")[0]) else {
            self.key = key
            letterShift = nil
            prefersFlats = false
            return
        }
        let isMinor = (tonic.suffix.hasPrefix("m") && !tonic.suffix.hasPrefix("maj")) || key.lowercased().contains("minor")
        let target = ((tonic.root.pitchClass + semitones) % 12 + 12) % 12
        // Keys written with flats: major F B♭ E♭ A♭ D♭; minor D G C F B♭ E♭.
        prefersFlats = (isMinor ? [2, 7, 0, 5, 10, 3] : [5, 10, 3, 8, 1]).contains(target)
        let newRoot = semitones % 12 == 0 ? tonic.root : NoteName(pitchClass: target, prefersFlats: prefersFlats)
        letterShift = newRoot.letter - tonic.root.letter
        let rest = key.trimmingCharacters(in: .whitespaces).dropFirst(tonic.root.text.count)
        tonic.root = newRoot
        self.key = newRoot.text + rest
    }

    public func transpose(_ note: NoteName) -> NoteName {
        guard semitones % 12 != 0 else { return note }
        let target = ((note.pitchClass + semitones) % 12 + 12) % 12
        // Moving every letter by the same distance keeps chords spelled as in the original.
        if let letterShift {
            let letter = ((note.letter + letterShift) % 7 + 7) % 7
            let natural = NoteName(letter: letter, accidental: 0).pitchClass
            let accidental = (target - natural + 18) % 12 - 6
            let candidate = NoteName(letter: letter, accidental: max(-2, min(2, accidental)))
            let isAwkward = [4, 11].contains(natural) && accidental == 1 || [0, 5].contains(natural) && accidental == -1
            if abs(accidental) <= 1, !isAwkward || note.accidental != 0 { return candidate }
        }
        return NoteName(pitchClass: target, prefersFlats: prefersFlats)
    }

    /// Text that is not a chord, such as "N.C.", comes back unchanged.
    public func transpose(_ text: String) -> String {
        guard semitones % 12 != 0, var chord = Chord(text) else { return text }
        chord.root = transpose(chord.root)
        chord.bass = chord.bass.map(transpose)
        return chord.text
    }
}
