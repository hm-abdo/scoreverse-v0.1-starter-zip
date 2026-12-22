import Foundation

/// Stored PDFs are named `<score id>-<title>.pdf`. Keeping the id in the name
/// lets the library be rebuilt, annotations included, if its index is damaged.
enum ScoreFileName {
    private static let uuidLength = 36
    /// File systems limit a name to 255 bytes; this leaves room for the id.
    private static let maxTitleBytes = 180

    static func make(id: UUID, title: String) -> String {
        var safe = title
            .components(separatedBy: CharacterSet(charactersIn: "/\\:").union(.controlCharacters))
            .joined(separator: "-")
        while safe.utf8.count > maxTitleBytes { safe.removeLast() }
        return "\(id.uuidString)-\(safe).pdf"
    }

    static func parse(_ fileName: String) -> (id: UUID, title: String)? {
        guard fileName.lowercased().hasSuffix(".pdf"),
              let id = UUID(uuidString: String(fileName.prefix(uuidLength))) else { return nil }
        let rest = fileName.dropFirst(uuidLength).dropLast(4)
        guard rest.first == "-" else { return nil }
        let title = String(rest.dropFirst())
        return (id, title.isEmpty ? "Untitled score" : title)
    }
}
