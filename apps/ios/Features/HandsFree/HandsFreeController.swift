import Combine
import ScoreverseCore
import SwiftUI

/// Turns pages by moving the head. Off until the player turns it on, and off
/// again when they leave the music. Touch and pedals always keep working.
@MainActor
final class HandsFreeController: ObservableObject {
    enum Status: Equatable {
        case off
        /// Waiting for a face that looks at the music.
        case searching
        case watching
        case paused(tooManyTurns: Bool)
        case failed(String)
    }

    @Published private(set) var status = Status.off
    /// Set while the player teaches the app their movement.
    @Published private(set) var setupStep: HeadGestureSetup.Step?
    @Published private(set) var gesture: HeadGesture?
    /// Page turns, for whichever score is open.
    let commands = PassthroughSubject<ReaderCommand, Never>()

    private var source: HeadPoseSource?
    private var detector: HeadGestureDetector?
    private var setup: HeadGestureSetup?
    private var lastFace: TimeInterval = 0

    init() {
        #if DEBUG
        if DemoHeadPoseSource.isRequested { return }
        #endif
        gesture = HeadGesture(encoded: UserDefaults.standard.string(forKey: SettingsKey.headGesture))
    }

    var isOn: Bool { status != .off }

    // MARK: Playing

    func start() {
        guard let gesture else { return }
        close()
        detector = HeadGestureDetector(gesture: gesture)
        status = .searching
        open()
    }

    func stop() {
        close()
        if status != .off { status = .off }
    }

    /// One tap stops every page turn at once, and closes the camera.
    func pause() {
        close()
        status = .paused(tooManyTurns: false)
    }

    // MARK: Setup

    func startSetup() {
        close()
        status = .off
        let setup = HeadGestureSetup()
        self.setup = setup
        setupStep = setup.step
        open()
    }

    func endSetup() {
        guard setupStep != nil else { return }
        stop()
        setupStep = nil
    }

    func forgetGesture() {
        stop()
        gesture = nil
        UserDefaults.standard.removeObject(forKey: SettingsKey.headGesture)
    }

    private func finishSetup(_ gesture: HeadGesture) {
        close()
        self.gesture = gesture
        #if DEBUG
        if DemoHeadPoseSource.isRequested { return }
        #endif
        UserDefaults.standard.set(gesture.encoded, forKey: SettingsKey.headGesture)
    }

    // MARK: Camera

    private func open() {
        let source = Self.makeSource()
        source.onPose = { [weak self] pose, time in self?.receive(pose, at: time) }
        source.onFailure = { [weak self] message in
            self?.close()
            self?.status = .failed(message)
        }
        self.source = source
        source.start()
    }

    private func close() {
        source?.stop()
        source = nil
        detector = nil
        setup = nil
    }

    private static func makeSource() -> HeadPoseSource {
        #if DEBUG
        if DemoHeadPoseSource.isRequested { return DemoHeadPoseSource() }
        #endif
        return CameraHeadPoseSource()
    }

    private func receive(_ pose: HeadPose?, at time: TimeInterval) {
        if setup != nil {
            setup?.update(pose, at: time)
            // Publish changes only, or the screen would be redrawn for every picture.
            if let step = setup?.step, step != setupStep { setupStep = step }
            if case .done(let gesture) = setupStep { finishSetup(gesture) }
            return
        }
        guard detector != nil else { return }
        let event = detector?.update(pose, at: time)
        if pose != nil { lastFace = time }
        let isWatching = detector?.isReady == true && time - lastFace < 1
        let now: Status = isWatching ? .watching : .searching
        if status != now { status = now }
        switch event {
        case .next: commands.send(.nextPage)
        case .previous: commands.send(.previousPage)
        case .tooMany:
            close()
            status = .paused(tooManyTurns: true)
        case nil: break
        }
    }
}
