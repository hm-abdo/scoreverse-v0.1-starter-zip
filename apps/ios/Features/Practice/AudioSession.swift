import AVFoundation

/// One place that sets up the device's sound, so the metronome, player and
/// recorder can work together instead of switching each other off.
@MainActor
enum AudioSession {
    private(set) static var isRecording = false

    static func preparePlayback() throws {
        // While recording, the session already allows playing.
        guard !isRecording else { return }
        let session = AVAudioSession.sharedInstance()
        // Sounds even with the silent switch on, and alongside other music.
        try session.setCategory(.playback, options: .mixWithOthers)
        try session.setActive(true)
    }

    static func beginRecording() throws {
        let session = AVAudioSession.sharedInstance()
        try session.setCategory(.playAndRecord, options: [.mixWithOthers, .defaultToSpeaker, .allowBluetoothA2DP])
        try session.setActive(true)
        isRecording = true
    }

    static func endRecording() {
        isRecording = false
        try? preparePlayback()
    }
}
