import Foundation

public struct TimeSignature: Hashable, Sendable {
    public var beats: Int
    public var unit: Int
    public var label: String { "\(beats)/\(unit)" }

    public static let common: [TimeSignature] =
        [(2, 4), (3, 4), (4, 4), (5, 4), (6, 4), (3, 8), (5, 8), (6, 8), (7, 8), (9, 8), (12, 8)]
            .map { TimeSignature(beats: $0.0, unit: $0.1) }

    /// First beat strong; in compound time (6/8, 9/8, 12/8) also every third beat.
    public var defaultAccents: [Accent] {
        let isCompound = unit == 8 && beats > 3 && beats.isMultiple(of: 3)
        return (0..<beats).map { $0 == 0 || (isCompound && $0.isMultiple(of: 3)) ? .strong : .normal }
    }
}

public enum Accent: Sendable {
    case strong, normal, silent

    public var next: Accent {
        switch self {
        case .strong: return .normal
        case .normal: return .silent
        case .silent: return .strong
        }
    }
}

public struct MetronomeSettings: Equatable, Sendable {
    public static let tempoRange = 20.0...300.0

    /// Beats per minute. In 6/8, a beat is one eighth note.
    public var tempo = 90.0 {
        didSet { tempo = min(max(tempo, Self.tempoRange.lowerBound), Self.tempoRange.upperBound) }
    }
    public var signature = TimeSignature(beats: 4, unit: 4) {
        didSet { if signature != oldValue { accents = signature.defaultAccents } }
    }
    public private(set) var accents = TimeSignature(beats: 4, unit: 4).defaultAccents
    /// Clicks per beat, 1 to 4.
    public var subdivision = 1 {
        didSet { subdivision = min(max(subdivision, 1), 4) }
    }

    public init() {}

    public mutating func cycleAccent(ofBeat beat: Int) {
        guard accents.indices.contains(beat) else { return }
        accents[beat] = accents[beat].next
    }
}

/// Writes metronome clicks straight into the audio stream. Timing is counted
/// in audio samples, so it does not drift when the app is busy.
public struct MetronomeRenderer {
    private let sampleRate: Double
    public private(set) var settings: MetronomeSettings
    /// Samples until the next click. The fraction is kept, so rounding never adds up.
    private var untilNextClick = 0.0
    /// Position of the next click, counted in subdivisions from the start of the bar.
    private var nextTick = 0
    /// The beat most recently started, for the display.
    public private(set) var currentBeat = 0

    private var clickAge = 0
    private var clickStep = 0.0
    private var clickVolume = 0.0

    public init(sampleRate: Double, settings: MetronomeSettings) {
        self.sampleRate = sampleRate
        self.settings = settings
    }

    private func interval(_ settings: MetronomeSettings) -> Double {
        sampleRate * 60 / settings.tempo / Double(settings.subdivision)
    }

    /// Applies new settings without stopping. A tempo change takes effect within the current beat.
    public mutating func update(_ new: MetronomeSettings) {
        guard new != settings else { return }
        if new.subdivision != settings.subdivision || new.signature != settings.signature {
            // Tick numbers change meaning, so continue from the next whole beat.
            let ticksToBeat = (settings.subdivision - nextTick % settings.subdivision) % settings.subdivision
            let beatsLeft = (untilNextClick + Double(ticksToBeat) * interval(settings)) / (sampleRate * 60 / settings.tempo)
            let nextBeat = (nextTick + ticksToBeat) / settings.subdivision
            untilNextClick = beatsLeft * sampleRate * 60 / new.tempo
            nextTick = (nextBeat % new.signature.beats) * new.subdivision
        } else {
            untilNextClick *= interval(new) / interval(settings)
        }
        settings = new
    }

    public mutating func render(into output: UnsafeMutableBufferPointer<Float>) {
        let clickLength = Int(sampleRate * 0.04)
        for index in output.indices {
            if untilNextClick < 1 {
                startTick()
                untilNextClick += interval(settings)
            }
            untilNextClick -= 1

            guard clickVolume > 0 else { output[index] = 0; continue }
            let fade = exp(-6 * Double(clickAge) / Double(clickLength))
            output[index] = Float(clickVolume * fade * cos(clickStep * Double(clickAge)))
            clickAge += 1
            if clickAge >= clickLength { clickVolume = 0 }
        }
    }

    private mutating func startTick() {
        let beat = nextTick / settings.subdivision
        let isOnBeat = nextTick % settings.subdivision == 0
        nextTick = (nextTick + 1) % (settings.signature.beats * settings.subdivision)
        if isOnBeat { currentBeat = beat }

        let accent = settings.accents[beat]
        guard accent != .silent else { return }
        let (pitch, volume): (Double, Double)
        switch (isOnBeat, accent) {
        case (false, _): (pitch, volume) = (800, 0.25)
        case (true, .strong): (pitch, volume) = (1600, 0.9)
        default: (pitch, volume) = (1000, 0.6)
        }
        clickAge = 0
        clickStep = 2 * .pi * pitch / sampleRate
        clickVolume = volume
    }
}

/// Works out a tempo from taps.
public struct TapTempo: Sendable {
    private var taps: [TimeInterval] = []

    public init() {}

    /// Returns the tempo once there are two taps. A pause of over two seconds
    /// starts a new measurement; only the last few taps count.
    public mutating func tap(at time: TimeInterval) -> Double? {
        if let last = taps.last, time - last > 2 || time <= last { taps = [] }
        taps.append(time)
        taps = Array(taps.suffix(6))
        guard taps.count > 1 else { return nil }
        return 60 * Double(taps.count - 1) / (taps[taps.count - 1] - taps[0])
    }
}
