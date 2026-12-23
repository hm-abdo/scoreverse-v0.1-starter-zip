import Foundation

/// How a face is held, in degrees. Which way is positive does not matter: the
/// setup learns it from the player.
public struct HeadPose: Equatable, Sendable {
    /// Tilting the head towards a shoulder.
    public var roll: Double
    /// Turning the head to the side.
    public var yaw: Double

    public init(roll: Double, yaw: Double) {
        self.roll = roll
        self.yaw = yaw
    }
}

/// The movement a player chose for "next page". The opposite one means "previous page".
public struct HeadGesture: Codable, Equatable, Sendable {
    public enum Axis: String, Codable, Sendable { case roll, yaw }
    public var axis: Axis
    /// How far the head moved during setup, with its sign.
    public var angle: Double

    public init(axis: Axis, angle: Double) {
        self.axis = axis
        self.angle = angle
    }

    /// Unreadable text gives nil, so the player is asked to set it up again.
    public init?(encoded: String?) {
        guard let data = encoded?.data(using: .utf8), let gesture = try? JSONDecoder().decode(Self.self, from: data),
              gesture.angle.isFinite, gesture.angle != 0 else { return nil }
        self = gesture
    }

    public var encoded: String {
        (try? JSONEncoder().encode(self)).map { String(decoding: $0, as: UTF8.self) } ?? ""
    }

    /// Large enough that ordinary swaying does not reach it.
    var threshold: Double { max(10, abs(angle) * 0.6) }

    func value(of pose: HeadPose) -> Double { axis == .roll ? pose.roll : pose.yaw }
}

/// Recognizes a head held still for a second, and gives its average position.
private struct StillHead {
    private var samples: [(time: TimeInterval, pose: HeadPose)] = []

    mutating func add(_ pose: HeadPose, at time: TimeInterval) -> HeadPose? {
        samples.append((time, pose))
        samples.removeAll { time - $0.time > 1 }
        let rolls = samples.map(\.pose.roll), yaws = samples.map(\.pose.yaw)
        guard samples.count >= 5, time - samples[0].time >= 0.8,
              rolls.max()! - rolls.min()! < 6, yaws.max()! - yaws.min()! < 6 else { return nil }
        let count = Double(samples.count)
        return HeadPose(roll: rolls.reduce(0, +) / count, yaw: yaws.reduce(0, +) / count)
    }

    mutating func reset() { samples = [] }
}

/// Learns the player's own movement: look at the music, move the head, look back.
public struct HeadGestureSetup: Sendable {
    public enum Step: Equatable, Sendable {
        case lookAtMusic, moveHead, lookBack
        case done(HeadGesture)
    }

    /// Smaller movements also happen while playing.
    static let smallestAngle = 15.0

    public private(set) var step = Step.lookAtMusic
    private var still = StillHead()
    private var start = HeadPose(roll: 0, yaw: 0)
    private var movedSince: TimeInterval?
    private var peak = HeadPose(roll: 0, yaw: 0)

    public init() {}

    /// Nil means that no face is visible.
    public mutating func update(_ pose: HeadPose?, at time: TimeInterval) {
        guard let pose else {
            movedSince = nil
            if step == .lookAtMusic { still.reset() }
            return
        }
        let offset = HeadPose(roll: pose.roll - start.roll, yaw: pose.yaw - start.yaw)
        let size = max(abs(offset.roll), abs(offset.yaw))
        switch step {
        case .lookAtMusic:
            guard let position = still.add(pose, at: time) else { return }
            start = position
            step = .moveHead
        case .moveHead:
            guard size >= Self.smallestAngle else { return movedSince = nil }
            // One wrong measurement is not a movement.
            let since = movedSince ?? time
            movedSince = since
            if time - since >= 0.2 {
                peak = offset
                step = .lookBack
            }
        case .lookBack:
            if abs(offset.roll) > abs(peak.roll) { peak.roll = offset.roll }
            if abs(offset.yaw) > abs(peak.yaw) { peak.yaw = offset.yaw }
            guard size < Self.smallestAngle / 2 else { return }
            step = .done(abs(peak.roll) >= abs(peak.yaw)
                ? HeadGesture(axis: .roll, angle: peak.roll) : HeadGesture(axis: .yaw, angle: peak.yaw))
        case .done:
            break
        }
    }
}

/// Turns head positions into page turns. It prefers missing a movement to
/// turning a page nobody asked for.
public struct HeadGestureDetector: Sendable {
    public enum Event: Equatable, Sendable {
        case next, previous
        /// So many turns in a row are not deliberate. The caller should pause.
        case tooMany
    }

    private let gesture: HeadGesture
    private var still = StillHead()
    /// The angle while looking at the music. Nil until the head has been still.
    private var neutral: Double?
    /// A movement counts once; the head must come back before the next one.
    private var isArmed = false
    private var beyond: (since: TimeInterval, isNext: Bool)?
    private var awaySince: TimeInterval?
    private var lastTime: TimeInterval?
    private var turns: [TimeInterval] = []

    public init(gesture: HeadGesture) {
        self.gesture = gesture
    }

    /// False while it still has to learn where the player looks.
    public var isReady: Bool { neutral != nil }

    /// Nil means that no face is visible.
    public mutating func update(_ pose: HeadPose?, at time: TimeInterval) -> Event? {
        guard let pose else {
            // Someone who looked away or left must come back before anything turns.
            beyond = nil
            isArmed = false
            if let lastTime, time - lastTime > 2 { forgetPosition() }
            return nil
        }
        if let lastTime, time - lastTime > 2 { forgetPosition() }
        let elapsed = lastTime.map { time - $0 } ?? 0
        lastTime = time

        guard let middle = neutral else {
            if let position = still.add(pose, at: time) {
                neutral = gesture.value(of: position)
                isArmed = true
            }
            return nil
        }
        let offset = gesture.value(of: pose) - middle
        let threshold = gesture.threshold
        if abs(offset) < threshold / 2 {
            isArmed = true
            beyond = nil
            awaySince = nil
            // Follow slow changes of posture.
            neutral = middle + offset * min(1, elapsed * 0.1)
            return nil
        }
        // Sitting differently for a while is a new position, not a gesture.
        let away = awaySince ?? time
        awaySince = away
        if time - away > 5 {
            forgetPosition()
            return nil
        }
        guard isArmed, abs(offset) >= threshold else {
            beyond = nil
            return nil
        }
        let isNext = (offset > 0) == (gesture.angle > 0)
        guard let started = beyond, started.isNext == isNext else {
            beyond = (time, isNext)
            return nil
        }
        guard time - started.since >= 0.25 else { return nil }
        isArmed = false
        beyond = nil
        turns = turns.filter { time - $0 < 6 } + [time]
        if turns.count >= 5 {
            turns = []
            return .tooMany
        }
        return isNext ? .next : .previous
    }

    private mutating func forgetPosition() {
        neutral = nil
        isArmed = false
        beyond = nil
        awaySince = nil
        still.reset()
    }
}
