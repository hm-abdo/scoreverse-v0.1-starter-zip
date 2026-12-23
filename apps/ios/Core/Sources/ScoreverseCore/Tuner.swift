import Foundation

/// Finds the pitch of a single note in a short piece of audio, by comparing the
/// sound with a delayed copy of itself (the McLeod pitch method).
public struct PitchDetector: Sendable {
    /// How many samples to pass to `frequency(in:)`.
    public static let windowSize = 4096
    private static let range = 40.0...2200.0
    private let sampleRate: Double

    public init(sampleRate: Double) {
        self.sampleRate = sampleRate
    }

    /// Nil when there is silence, noise or no clear single note.
    public func frequency(in samples: [Float]) -> Double? {
        let maxLag = min(Int(sampleRate / Self.range.lowerBound), samples.count / 2)
        guard maxLag > 8 else { return nil }
        let mean = samples.reduce(0, +) / Float(samples.count)
        let signal = samples.map { $0 - mean }
        let power = signal.reduce(0) { $0 + $1 * $1 } / Float(signal.count)
        guard power > 1e-6 else { return nil } // about -60 dB

        let match = similarity(signal, maxLag: maxLag)
        let peaks = peakLags(match)
        guard let best = peaks.map({ match[$0] }).max(), best > 0.9 else { return nil }
        // The first strong peak is one period; later ones are multiples of it.
        guard let first = peaks.first(where: { match[$0] > 0.93 * best }) else { return nil }

        // Measure across as many periods as fit: the error is divided by their number.
        var period = refine(match, first)
        var count = 1.0
        while true {
            let next = min(count * 2, (Double(maxLag - 2) / period).rounded(.down))
            guard next > count else { break }
            let guess = Int((period * next).rounded())
            let reach = max(1, Int(period / 4))
            let lags = max(1, guess - reach)...min(maxLag - 2, guess + reach)
            guard let peak = lags.max(by: { match[$0] < match[$1] }), match[peak] > 0.8 * best else { break }
            period = refine(match, peak) / next
            count = next
        }
        let frequency = sampleRate / period
        return Self.range.contains(frequency) ? frequency : nil
    }

    /// 1 where the delayed copy matches exactly, near 0 where it is unrelated.
    private func similarity(_ x: [Float], maxLag: Int) -> [Float] {
        x.withUnsafeBufferPointer { x in
            (0..<maxLag).map { lag in
                var product: Float = 0, energy: Float = 0
                for i in 0..<(x.count - lag) {
                    let a = x[i], b = x[i + lag]
                    product += a * b
                    energy += a * a + b * b
                }
                return energy > 0 ? 2 * product / energy : 0
            }
        }
    }

    /// The highest point of each positive stretch after the first dip below zero.
    private func peakLags(_ match: [Float]) -> [Int] {
        guard var lag = match.firstIndex(where: { $0 < 0 }) else { return [] }
        var peaks: [Int] = []
        while lag < match.count - 1 {
            guard match[lag] > 0 else { lag += 1; continue }
            var top = lag
            while lag < match.count - 1, match[lag] > 0 {
                if match[lag] > match[top] { top = lag }
                lag += 1
            }
            if match[top] >= match[top - 1], match[top] >= match[top + 1] { peaks.append(top) }
        }
        return peaks
    }

    /// Fits a parabola through a peak to place it between two samples.
    private func refine(_ match: [Float], _ lag: Int) -> Double {
        let (a, b, c) = (Double(match[lag - 1]), Double(match[lag]), Double(match[lag + 1]))
        let curve = a - 2 * b + c
        return curve < 0 ? Double(lag) + 0.5 * (a - c) / curve : Double(lag)
    }
}

/// A frequency described as a musical note.
public struct NoteReading: Equatable, Sendable {
    public static let names = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"]

    /// MIDI number: 69 is the A above middle C.
    public var midi: Int
    /// Distance from the note: negative is flat, positive is sharp. 100 cents is a semitone.
    public var cents: Double

    public var name: String { Self.names[midi % 12] }
    public var octave: Int { midi / 12 - 1 }

    /// The nearest note, or the nearest of `targets` when given, for example guitar strings.
    public init(frequency: Double, referencePitch: Double = 440, targets: [Int] = []) {
        let exact = 69 + 12 * log2(frequency / referencePitch)
        midi = targets.min { abs(Double($0) - exact) < abs(Double($1) - exact) } ?? Int(exact.rounded())
        cents = (exact - Double(midi)) * 100
    }
}

public struct Tuning: Identifiable, Hashable, Sendable {
    public var name: String
    /// MIDI numbers of the open strings. Empty means every note.
    public var strings: [Int]
    public var id: String { name }

    public static let presets = [
        Tuning(name: "Chromatic", strings: []),
        Tuning(name: "Guitar", strings: [40, 45, 50, 55, 59, 64]),
        Tuning(name: "Guitar, drop D", strings: [38, 45, 50, 55, 59, 64]),
        Tuning(name: "Bass", strings: [28, 33, 38, 43]),
        Tuning(name: "Ukulele", strings: [67, 60, 64, 69]),
        Tuning(name: "Violin", strings: [55, 62, 69, 76]),
        Tuning(name: "Viola", strings: [48, 55, 62, 69]),
        Tuning(name: "Cello", strings: [36, 43, 50, 57])
    ]
}
