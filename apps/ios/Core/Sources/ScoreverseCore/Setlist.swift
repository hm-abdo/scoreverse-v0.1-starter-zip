import Foundation

/// Scores in performance order. The same score may appear more than once.
public struct Setlist: Identifiable, Hashable, Sendable {
    public struct Item: Identifiable, Hashable, Sendable {
        public let id: UUID
        public var scoreID: UUID

        public init(id: UUID = UUID(), scoreID: UUID) {
            self.id = id
            self.scoreID = scoreID
        }
    }

    public let id: UUID
    public var name: String
    public var notes: String
    public var items: [Item]

    public init(id: UUID = UUID(), name: String, notes: String = "", items: [Item] = []) {
        self.id = id
        self.name = name
        self.notes = notes
        self.items = items
    }

    /// An independent copy with its own identity.
    public func copy(named name: String) -> Setlist {
        Setlist(name: name, notes: notes, items: items.map { Item(scoreID: $0.scoreID) })
    }
}
