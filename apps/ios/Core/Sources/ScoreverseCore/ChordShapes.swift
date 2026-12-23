import Foundation

/// How to hold a chord on a fretted instrument.
public struct ChordShape: Hashable, Sendable {
    /// One entry per string, lowest-written string first. Nil is muted, 0 is open.
    public var frets: [Int?]
    /// The fret one finger presses across several strings, if any.
    public var barre: Int?

    /// The usual short form, for example x32010.
    public var text: String {
        let wide = frets.contains { ($0 ?? 0) > 9 }
        return frets.map { $0.map(String.init) ?? "x" }.joined(separator: wide ? " " : "")
    }
    /// The lowest pressed fret, or 0 when nothing is pressed.
    public var position: Int { frets.compactMap { $0 }.filter { $0 > 0 }.min() ?? 0 }
}

public struct FrettedInstrument: Hashable, Identifiable, Sendable {
    public var name: String
    /// MIDI numbers of the open strings.
    public var strings: [Int]
    public var id: String { name }
    /// Four-string instruments leave the bass to others, so any chord note may be lowest.
    private var hasBassNote: Bool { strings.count > 4 }

    public static let guitar = FrettedInstrument(name: "Guitar", strings: [40, 45, 50, 55, 59, 64])
    public static let ukulele = FrettedInstrument(name: "Ukulele", strings: [67, 60, 64, 69])
    public static let mandolin = FrettedInstrument(name: "Mandolin", strings: [55, 62, 69, 76])
    public static let all = [guitar, ukulele, mandolin]

    /// Playable ways to hold a chord, easiest first, each at a different place on
    /// the neck. They are worked out from the tuning, so unusual chords work too.
    public func shapes(for chord: Chord, limit: Int = 5) -> [ChordShape] {
        guard let intervals = chord.intervals, let notes = chord.pitchClasses else { return [] }
        // In four-note chords and larger, the plain fifth can be left out.
        let fifth = (chord.root.pitchClass + 7) % 12
        let canDropFifth = intervals.count > 3 && chord.bass?.pitchClass != fifth
        var required = Set(notes)
        if canDropFifth { required.remove(fifth) }
        // Too many notes for the strings: keep the root, third, seventh and highest colour.
        if required.count > strings.count { required = Set([0, 1, 3, intervals.count - 1].map { notes[$0] }) }
        let lowest = chord.bass?.pitchClass ?? chord.root.pitchClass

        var best: [Int: (shape: ChordShape, cost: Double)] = [:]
        for base in 1...9 {
            var frets: [Int?] = []
            func search() {
                if frets.count == strings.count {
                    guard let (shape, cost) = rate(frets, required: required, lowest: lowest, fifth: canDropFifth ? fifth : nil) else { return }
                    let place = shape.position
                    if cost < best[place]?.cost ?? .infinity { best[place] = (shape, cost) }
                    return
                }
                let open = strings[frets.count]
                var options: [Int?] = (base...(base + 3)).filter { notes.contains((open + $0) % 12) }
                if base <= 3, notes.contains(open % 12) { options.append(0) }
                // Only the low strings may be left out.
                if strings.count > 4, frets.allSatisfy({ $0 == nil }), frets.count < 2 { options.append(nil) }
                for option in options {
                    frets.append(option)
                    search()
                    frets.removeLast()
                }
            }
            search()
        }
        return best.values.sorted { ($0.cost, $0.shape.text) < ($1.cost, $1.shape.text) }.prefix(limit).map(\.shape)
    }

    /// Nil when the shape lacks a note or cannot be held.
    private func rate(_ frets: [Int?], required: Set<Int>, lowest: Int, fifth: Int?) -> (ChordShape, Double)? {
        let sounding = zip(strings, frets).compactMap { string, fret in fret.map { string + $0 } }
        let pitches = Set(sounding.map { $0 % 12 })
        guard required.isSubset(of: pitches) else { return nil }
        if hasBassNote { guard let bottom = sounding.min(), bottom % 12 == lowest else { return nil } }

        let pressed = frets.compactMap { $0 }.filter { $0 > 0 }
        guard let low = pressed.min(), let high = pressed.max() else {
            return (ChordShape(frets: frets, barre: nil), 0)
        }
        guard high - low <= 3 else { return nil }
        var fingers = pressed.count
        var barre: Int?
        // One finger can cover the lowest fret if no open or muted string lies under it.
        if let first = frets.firstIndex(of: low), let last = frets.lastIndex(of: low), last > first,
           frets[first...last].allSatisfy({ ($0 ?? 0) >= low }), frets[last...].allSatisfy({ $0 != 0 }) {
            let saved = frets[first...last].filter { $0 == low }.count - 1
            if fingers > 4 || last - first > 2 || low > 1 && saved > 1 {
                fingers -= saved
                barre = low
            }
        }
        guard fingers <= 4 else { return nil }
        let muted = frets.filter { $0 == nil }.count
        var cost = Double(fingers) + 1.5 * Double(muted) + 0.7 * Double(high) + (barre == nil ? 0 : 0.5)
        // Reaching far up while other strings must ring open is awkward.
        if high > 3 { cost += Double(frets.filter { $0 == 0 }.count) }
        if let fifth, !pitches.contains(fifth) { cost += 0.5 }
        return (ChordShape(frets: frets, barre: barre), cost)
    }
}
