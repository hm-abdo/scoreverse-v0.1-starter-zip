import Foundation

/// One score in the library. The PDF itself lives on disk under `fileName`.
public struct ScoreDocument: Identifiable, Codable, Hashable, Sendable {
    public let id: UUID
    public var title: String
    public var fileName: String
    public var dateAdded: Date
    public var lastOpened: Date?
    /// Optional so that libraries written by the original starter still load.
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
