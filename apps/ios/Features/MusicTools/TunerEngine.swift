import AVFoundation
import Combine
import ScoreverseCore

/// Listens to the microphone and reports the pitch. Audio is analysed in
/// memory on the device and is never stored.
@MainActor
final class TunerEngine: ObservableObject {
    enum State: Equatable {
        case stopped, listening, microphoneDenied, unavailable
    }

    @Published private(set) var state = State.stopped
    /// The last clear pitch, in hertz. Nil in silence.
    @Published private(set) var frequency: Double?

    private let engine = AVAudioEngine()
    private var quietReadings = 0
    private var usesMicrophone = false

    func start() async {
        guard state != .listening else { return }
        guard await AVAudioApplication.requestRecordPermission() else {
            state = .microphoneDenied
            return
        }
        do {
            usesMicrophone = true
            let session = AVAudioSession.sharedInstance()
            // Measurement mode turns off voice processing, which would bend the pitch.
            try session.setCategory(.record, mode: .measurement)
            try session.setActive(true)
            let format = engine.inputNode.outputFormat(forBus: 0)
            guard format.sampleRate > 0, format.channelCount > 0 else {
                throw CocoaError(.featureUnsupported)
            }
            Self.listen(to: engine.inputNode, format: format) { [weak self] frequency in
                Task { @MainActor in self?.show(frequency) }
            }
            try engine.start()
            state = .listening
        } catch {
            stop()
            state = .unavailable
        }
    }

    func stop() {
        // The metronome may be using the audio system; leave it alone unless we did.
        guard usesMicrophone else { return }
        usesMicrophone = false
        engine.inputNode.removeTap(onBus: 0)
        engine.stop()
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        frequency = nil
        state = .stopped
    }

    /// Keeps the last note through brief gaps, so the display does not flicker.
    private func show(_ new: Double?) {
        guard state == .listening else { return }
        if let new {
            quietReadings = 0
            // Smooth small movements; jump straight to a different note.
            if let old = frequency, abs(1200 * log2(new / old)) < 50 {
                frequency = old + (new - old) * 0.4
            } else {
                frequency = new
            }
        } else {
            quietReadings += 1
            if quietReadings > 8 { frequency = nil }
        }
    }

    /// Outside the main actor, because audio arrives on its own thread.
    nonisolated private static func listen(
        to node: AVAudioInputNode, format: AVAudioFormat, report: @escaping @Sendable (Double?) -> Void
    ) {
        let detector = PitchDetector(sampleRate: format.sampleRate)
        let size = PitchDetector.windowSize
        node.removeTap(onBus: 0)
        node.installTap(onBus: 0, bufferSize: AVAudioFrameCount(size), format: format) { buffer, _ in
            guard let samples = buffer.floatChannelData?[0] else { return }
            let count = Int(buffer.frameLength)
            guard count > 0 else { return }
            // The system may hand over more than asked for; the newest part is enough.
            let start = max(0, count - size)
            report(detector.frequency(in: Array(UnsafeBufferPointer(start: samples + start, count: count - start))))
        }
    }
}
