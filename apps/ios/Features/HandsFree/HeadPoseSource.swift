import AVFoundation
import ScoreverseCore
import Vision

/// Something that reports how the player holds their head. Both closures are called on the main thread.
protocol HeadPoseSource: AnyObject {
    /// Nil means that no face is visible. The time is in seconds.
    var onPose: @MainActor (HeadPose?, TimeInterval) -> Void { get set }
    var onFailure: @MainActor (String) -> Void { get set }
    func start()
    func stop()
}

/// Reads the head position from the front camera. Each picture is examined on
/// the device and dropped at once; none is stored or sent anywhere.
final class CameraHeadPoseSource: NSObject, HeadPoseSource {
    var onPose: @MainActor (HeadPose?, TimeInterval) -> Void = { _, _ in }
    var onFailure: @MainActor (String) -> Void = { _ in }

    private let session = AVCaptureSession()
    private let output = AVCaptureVideoDataOutput()
    /// Everything about the camera happens here, away from the screen.
    private let queue = DispatchQueue(label: "hands-free camera", qos: .userInitiated)
    private var rotation: AVCaptureDevice.RotationCoordinator?
    private var rotationChanges: NSKeyValueObservation?
    private var observers: [NSObjectProtocol] = []
    private var lastTime: TimeInterval = 0
    /// Used on the main thread only. Permission can arrive after hands-free was turned off again.
    private var isWanted = false

    func start() {
        isWanted = true
        AVCaptureDevice.requestAccess(for: .video) { [weak self] isAllowed in
            DispatchQueue.main.async {
                guard let self, self.isWanted else { return }
                guard isAllowed else {
                    self.onFailure("Allow SCOREVERSE to use the camera in the Settings app, then try again.")
                    return
                }
                self.open()
            }
        }
    }

    func stop() {
        isWanted = false
        observers.forEach { NotificationCenter.default.removeObserver($0) }
        observers = []
        rotationChanges = nil
        rotation = nil
        queue.async { [session, output] in
            output.setSampleBufferDelegate(nil, queue: nil)
            if session.isRunning { session.stopRunning() }
        }
    }

    private func open() {
        guard let camera = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .front),
              let input = try? AVCaptureDeviceInput(device: camera) else {
            report("This device has no front camera that can be used.")
            return
        }
        observe()
        queue.async { [weak self] in
            guard let self else { return }
            self.session.beginConfiguration()
            // Small pictures are enough to find a face, and save battery.
            if self.session.canSetSessionPreset(.vga640x480) { self.session.sessionPreset = .vga640x480 }
            if self.session.inputs.isEmpty, self.session.canAddInput(input) { self.session.addInput(input) }
            if self.session.outputs.isEmpty, self.session.canAddOutput(self.output) { self.session.addOutput(self.output) }
            self.output.alwaysDiscardsLateVideoFrames = true
            self.output.setSampleBufferDelegate(self, queue: self.queue)
            self.session.commitConfiguration()
            guard !self.session.inputs.isEmpty, !self.session.outputs.isEmpty else {
                self.report("The camera could not be started.")
                return
            }
            self.session.startRunning()
        }
        // Keeps the picture upright however the iPad stands.
        let rotation = AVCaptureDevice.RotationCoordinator(device: camera, previewLayer: nil)
        self.rotation = rotation
        rotationChanges = rotation.observe(\.videoRotationAngleForHorizonLevelCapture, options: [.initial, .new]) { [weak self] rotation, _ in
            let angle = rotation.videoRotationAngleForHorizonLevelCapture
            self?.queue.async {
                guard let connection = self?.output.connection(with: .video),
                      connection.isVideoRotationAngleSupported(angle) else { return }
                connection.videoRotationAngle = angle
            }
        }
    }

    private func observe() {
        let center = NotificationCenter.default
        observers.append(center.addObserver(forName: .AVCaptureSessionRuntimeError, object: session, queue: .main) { [weak self] _ in
            self?.report("The camera stopped working.")
        })
        observers.append(center.addObserver(forName: .AVCaptureSessionWasInterrupted, object: session, queue: .main) { [weak self] note in
            let reason = (note.userInfo?[AVCaptureSessionInterruptionReasonKey] as? Int)
                .flatMap { AVCaptureSession.InterruptionReason(rawValue: $0) }
            // In the background the camera sleeps, and wakes up by itself.
            guard reason != .videoDeviceNotAvailableInBackground else { return }
            self?.report("The camera is being used by another app, or is not available while two apps share the screen.")
        })
    }

    private func report(_ message: String) {
        DispatchQueue.main.async { [weak self] in
            guard let self, self.isWanted else { return }
            self.onFailure(message)
        }
    }
}

extension CameraHeadPoseSource: AVCaptureVideoDataOutputSampleBufferDelegate {
    func captureOutput(_ output: AVCaptureOutput, didOutput buffer: CMSampleBuffer, from connection: AVCaptureConnection) {
        let time = CMSampleBufferGetPresentationTimeStamp(buffer).seconds
        // About 15 pictures per second are plenty.
        guard abs(time - lastTime) >= 0.06, let picture = CMSampleBufferGetImageBuffer(buffer) else { return }
        lastTime = time
        let request = VNDetectFaceRectanglesRequest()
        try? VNImageRequestHandler(cvPixelBuffer: picture, orientation: .up).perform([request])
        // The player sits closest, so theirs is the largest face.
        let face = request.results?.max { $0.boundingBox.width < $1.boundingBox.width }
        var pose: HeadPose?
        if let roll = face?.roll?.doubleValue, let yaw = face?.yaw?.doubleValue {
            pose = HeadPose(roll: roll * 180 / .pi, yaw: yaw * 180 / .pi)
        }
        DispatchQueue.main.async { [weak self, pose] in
            guard let self, self.isWanted else { return }
            self.onPose(pose, time)
        }
    }
}

#if DEBUG
/// The simulator has no camera. This plays a head that tilts every few seconds, for UI tests.
final class DemoHeadPoseSource: HeadPoseSource {
    var onPose: @MainActor (HeadPose?, TimeInterval) -> Void = { _, _ in }
    var onFailure: @MainActor (String) -> Void = { _ in }
    private var timer: Timer?

    static var isRequested: Bool { ProcessInfo.processInfo.arguments.contains("-demoHandsFree") }

    func start() {
        let start = ProcessInfo.processInfo.systemUptime
        timer = Timer.scheduledTimer(withTimeInterval: 1.0 / 15, repeats: true) { [weak self] _ in
            let time = ProcessInfo.processInfo.systemUptime
            let isTilted = (time - start).truncatingRemainder(dividingBy: 4) > 3
            DispatchQueue.main.async { self?.onPose(HeadPose(roll: isTilted ? 25 : 0, yaw: 0), time) }
        }
    }

    func stop() {
        timer?.invalidate()
        timer = nil
    }
}
#endif
