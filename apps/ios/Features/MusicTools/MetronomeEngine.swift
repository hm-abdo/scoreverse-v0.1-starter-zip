import AVFoundation
import Combine
import os
import ScoreverseCore

/// Plays the metronome. The audio system asks for sound in small pieces, and
/// `MetronomeRenderer` fills them, so beats do not depend on the screen.
@MainActor
final class MetronomeEngine: ObservableObject {
    @Published private(set) var isRunning = false
    @Published var errorMessage: String?
    @Published var settings = MetronomeSettings() {
        didSet {
            let settings = settings
            renderer?.withLock { $0.update(settings) }
        }
    }

    private let engine = AVAudioEngine()
    private var source: AVAudioSourceNode?
    private var renderer: OSAllocatedUnfairLock<MetronomeRenderer>?
    private var observers: [AnyCancellable] = []

    /// The beat now sounding, or nil when stopped.
    var currentBeat: Int? {
        isRunning ? renderer?.withLock { $0.currentBeat } : nil
    }

    init() {
        let center = NotificationCenter.default
        // A phone call, or plugging in headphones, stops the audio system.
        observers = [AVAudioSession.interruptionNotification, .AVAudioEngineConfigurationChange].map { name in
            center.publisher(for: name)
                .receive(on: DispatchQueue.main)
                .sink { [weak self] note in
                    guard let self, note.name == AVAudioSession.interruptionNotification
                            || note.object as? AVAudioEngine === self.engine else { return }
                    self.stop()
                }
        }
    }

    func toggle() {
        if isRunning { stop() } else { start() }
    }

    func start() {
        guard !isRunning else { return }
        do {
            let session = AVAudioSession.sharedInstance()
            // Sounds even with the silent switch on, and alongside other music.
            try session.setCategory(.playback, options: .mixWithOthers)
            try session.setActive(true)

            let rate = engine.outputNode.outputFormat(forBus: 0).sampleRate
            guard rate > 0, let format = AVAudioFormat(standardFormatWithSampleRate: rate, channels: 1) else {
                throw CocoaError(.featureUnsupported)
            }
            let renderer = OSAllocatedUnfairLock(
                uncheckedState: MetronomeRenderer(sampleRate: rate, settings: settings)
            )
            let source = Self.makeSource(renderer, format: format)
            engine.attach(source)
            engine.connect(source, to: engine.mainMixerNode, format: format)
            self.source = source
            self.renderer = renderer
            try engine.start()
            isRunning = true
        } catch {
            stop()
            errorMessage = "The metronome could not start: \(error.localizedDescription)"
        }
    }

    func stop() {
        engine.stop()
        if let source { engine.detach(source) }
        source = nil
        renderer = nil
        isRunning = false
    }

    /// Outside the main actor, because the audio system calls it on its own thread.
    nonisolated private static func makeSource(
        _ renderer: OSAllocatedUnfairLock<MetronomeRenderer>, format: AVAudioFormat
    ) -> AVAudioSourceNode {
        AVAudioSourceNode(format: format) { _, _, _, buffers in
            for buffer in UnsafeMutableAudioBufferListPointer(buffers) {
                let samples = UnsafeMutableBufferPointer<Float>(buffer)
                renderer.withLockUnchecked { $0.render(into: samples) }
            }
            return noErr
        }
    }
}
