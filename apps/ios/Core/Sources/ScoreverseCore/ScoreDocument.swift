import Foundation

/// One score in the library. The PDF itself lives on disk under `fileName`.
public struct ScoreDocument: Identifiable, Hashable, Sendable {
    public let id: UUID
    public var title: String
    public var composer = ""
    public var arranger = ""
    public var instrument = ""
    public var musicalKey = ""
    /// 1 (easy) to 5 (hard), or nil when not set.
    public var difficulty: Int?
    public var isFavorite = false
    public var fileName: String
    public var dateAdded: Date
    public var lastOpened: Date?
    /// Nil for scores imported before page counts were recorded.
    public var pageCount: Int?

    public init(
        id: UUID = UUID(),
        title: String,
        fileName: String,
        dateAdded: Date = Date(),
        lastOpened: Date? = nil,
        pageCount: Int? = nil
    ) {
        self.id = id
        self.title = title
        self.fileName = fileName
        self.dateAdded = dateAdded
        self.lastOpened = lastOpened
        self.pageCount = pageCount
    }
}

/// A named group of scores. A score can be in several.
public struct ScoreCollection: Identifiable, Hashable, Sendable {
    public let id: UUID
    public var name: String
    public var scoreIDs: Set<UUID>
}

public struct Bookmark: Identifiable, Hashable, Sendable {
    public let id: UUID
    public var pageIndex: Int
    public var label: String
}
