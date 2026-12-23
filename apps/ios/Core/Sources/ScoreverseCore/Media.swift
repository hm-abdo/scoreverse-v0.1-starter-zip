import Foundation

/// A recording, or an imported audio or video file, that belongs to a score.
public struct MediaItem: Identifiable, Hashable, Sendable {
    public enum Kind: String, Sendable {
        case recording, audio, video
    }

    public let id: UUID
    public var scoreID: UUID
    public var kind: Kind
    public var title: String
    public var fileExtension: String
    public var dateAdded: Date

    public init(id: UUID = UUID(), scoreID: UUID, kind: Kind, title: String, fileExtension: String, dateAdded: Date = Date()) {
        self.id = id
        self.scoreID = scoreID
        self.kind = kind
        self.title = title
        self.fileExtension = fileExtension
        self.dateAdded = dateAdded
    }

    /// Says what the file is and whose it is, so a file can be put back in the
    /// library when the app was closed before it could be registered.
    public var fileName: String { "\(kind.rawValue)_\(scoreID.uuidString)_\(id.uuidString).\(fileExtension)" }

    init?(fileName: String, dateAdded: Date) {
        let dot = fileName.split(separator: ".", omittingEmptySubsequences: false)
        guard dot.count == 2 else { return nil }
        let parts = dot[0].split(separator: "_")
        guard parts.count == 3, let kind = Kind(rawValue: String(parts[0])),
              let scoreID = UUID(uuidString: String(parts[1])), let id = UUID(uuidString: String(parts[2])) else { return nil }
        self.init(id: id, scoreID: scoreID, kind: kind, title: "Recovered \(kind.rawValue)",
                  fileExtension: String(dot[1]), dateAdded: dateAdded)
    }
}

/// A remark at a moment in a recording.
public struct MediaNote: Identifiable, Hashable, Sendable {
    public let id: UUID
    public var time: Double
    public var text: String

    public init(id: UUID = UUID(), time: Double, text: String) {
        self.id = id
        self.time = time
        self.text = text
    }
}

/// Which page to show at each moment of a recording. Pages may come back, as
/// with repeats.
public struct TimingMap: Equatable, Sendable {
    public struct Point: Hashable, Sendable {
        public var time: Double
        public var pageIndex: Int

        public init(time: Double, pageIndex: Int) {
            self.time = time
            self.pageIndex = pageIndex
        }
    }

    public private(set) var points: [Point]

    public init(points: [Point] = []) {
        self.points = []
        for point in points.sorted(by: { $0.time < $1.time }) { mark(page: point.pageIndex, at: point.time) }
    }

    public var isEmpty: Bool { points.isEmpty }

    /// The page to show at a time; before the first mark, the first marked page.
    public func page(at time: Double) -> Int? {
        (points.last { $0.time <= time } ?? points.first)?.pageIndex
    }

    /// Records that a page starts at a time. A mark within half a second of
    /// another replaces it, so turning quickly past a page leaves only the last.
    public mutating func mark(page: Int, at time: Double) {
        points.removeAll { abs($0.time - time) < 0.5 }
        let index = points.firstIndex { $0.time > time } ?? points.count
        points.insert(Point(time: max(0, time), pageIndex: page), at: index)
    }

    /// Forgets marks after a time, for learning the rest of a piece again.
    public mutating func removeMarks(after time: Double) {
        points.removeAll { $0.time > time }
    }
}

/// The part of a recording between A and B, repeated for practice.
public struct LoopRange: Equatable, Sendable {
    public static let minimumLength = 0.5
    public private(set) var start: Double?
    public private(set) var end: Double?

    public init() {}

    /// Set once both ends are.
    public var range: ClosedRange<Double>? {
        guard let start, let end else { return nil }
        return start...end
    }

    /// Setting one end past the other drops the other, so a loop is never backwards.
    public mutating func setStart(_ time: Double) {
        start = max(0, time)
        if let end, end - time < Self.minimumLength { self.end = nil }
    }

    public mutating func setEnd(_ time: Double) {
        guard time >= Self.minimumLength else { return }
        end = time
        if let start, time - start < Self.minimumLength { self.start = nil }
    }
}

public struct PracticeSession: Hashable, Sendable {
    public var scoreID: UUID
    public var start: Date
    public var seconds: Double

    public init(scoreID: UUID, start: Date, seconds: Double) {
        self.scoreID = scoreID
        self.start = start
        self.seconds = seconds
    }
}

public struct PracticeSummary: Equatable, Sendable {
    public var today = 0.0
    /// Today and the six days before it.
    public var lastSevenDays = 0.0
    public var total = 0.0
    /// Days in a row with practice, up to today, or up to yesterday if today has none yet.
    public var streak = 0
    /// Most practised first.
    public var byScore: [Entry] = []

    public struct Entry: Hashable, Sendable {
        public var scoreID: UUID
        public var seconds: Double
        public var last: Date
    }

    public init(sessions: [PracticeSession], now: Date = Date(), calendar: Calendar = .current) {
        let todayStart = calendar.startOfDay(for: now)
        let weekStart = calendar.date(byAdding: .day, value: -6, to: todayStart) ?? todayStart
        var days: Set<Date> = [], scores: [UUID: Entry] = [:]
        for session in sessions {
            total += session.seconds
            if session.start >= todayStart { today += session.seconds }
            if session.start >= weekStart { lastSevenDays += session.seconds }
            days.insert(calendar.startOfDay(for: session.start))
            var entry = scores[session.scoreID] ?? Entry(scoreID: session.scoreID, seconds: 0, last: session.start)
            entry.seconds += session.seconds
            entry.last = max(entry.last, session.start)
            scores[session.scoreID] = entry
        }
        byScore = scores.values.sorted { ($0.seconds, $0.last) > ($1.seconds, $1.last) }

        var day = todayStart
        if !days.contains(day) { day = calendar.date(byAdding: .day, value: -1, to: day) ?? day }
        while days.contains(day), let previous = calendar.date(byAdding: .day, value: -1, to: day) {
            streak += 1
            day = previous
        }
    }
}
