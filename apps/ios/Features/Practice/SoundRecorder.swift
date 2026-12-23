import AVFoundation
import Combine
import ScoreverseCore

/// Records the microphone into a file for one score. The sound is written while
/// it is recorded, in a format that stays readable if the app is closed halfway.
@MainActor
final class SoundRecorder: ObservableObject {
    enum Failure: LocalizedError {
        case microphoneDenied, notStarted

        var errorDescription: String? {
            switch self {
            case .microphoneDenied: return "Allow the microphone for SCOREVERSE in the Settings app."
            case .notStarted: return "The recording could not start. Check that no call is active and that there is free space."
            }
        }
    }

    /// When the running recording began. Nil when not recording.
    @Published private(set) var startDate: Date?
    private var recorder: AVAudioRecorder?
    private var item: MediaItem?
    private var onFinish: ((MediaItem) -> Void)?
    private var interruptions: AnyCancellable?

    var isRecording: Bool { startDate != nil }

    /// Uncompressed: about 5 MB per minute. Compressed files are lost when cut off.
    static let settings: [String: Any] = [
        AVFormatIDKey: Int(kAudioFormatLinearPCM), AVSampleRateKey: 44_100, AVNumberOfChannelsKey: 1,
        AVLinearPCMBitDepthKey: 16, AVLinearPCMIsFloatKey: false, AVLinearPCMIsBigEndianKey: false
    ]

    init() {
        interruptions = NotificationCenter.default.publisher(for: AVAudioSession.interruptionNotification)
            .receive(on: DispatchQueue.main)
            .sink { [weak self] _ in self?.stop() }
    }

    /// `onFinish` is called however the recording ends, also by a phone call.
    func start(scoreID: UUID, in directory: URL, onFinish: @escaping (MediaItem) -> Void) async throws {
        guard !isRecording else { return }
        guard await AVAudioApplication.requestRecordPermission() else { throw Failure.microphoneDenied }
        guard !isRecording else { return }
        let title = "Recording \(Date().formatted(date: .abbreviated, time: .shortened))"
        let item = MediaItem(scoreID: scoreID, kind: .recording, title: title, fileExtension: "caf")
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        do {
            try AudioSession.beginRecording()
            let recorder = try AVAudioRecorder(url: directory.appendingPathComponent(item.fileName), settings: Self.settings)
            guard recorder.record() else { throw Failure.notStarted }
            self.recorder = recorder
        } catch {
            AudioSession.endRecording()
            try? FileManager.default.removeItem(at: directory.appendingPathComponent(item.fileName))
            throw error
        }
        self.item = item
        self.onFinish = onFinish
        startDate = Date()
    }

    func stop() {
        guard let recorder, let item else { return }
        recorder.stop()
        self.recorder = nil
        self.item = nil
        startDate = nil
        AudioSession.endRecording()
        onFinish?(item)
        onFinish = nil
    }
}
