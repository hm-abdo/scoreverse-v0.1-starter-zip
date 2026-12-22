import Foundation

struct ScoreDocument: Identifiable, Codable, Hashable {
    let id: UUID
    var title: String
    var fileName: String
    var dateAdded: Date
    var lastOpened: Date?

    init(id: UUID = UUID(), title: String, fileName: String, dateAdded: Date = .now, lastOpened: Date? = nil) {
        self.id = id
        self.title = title
        self.fileName = fileName
        self.dateAdded = dateAdded
        self.lastOpened = lastOpened
    }
}
