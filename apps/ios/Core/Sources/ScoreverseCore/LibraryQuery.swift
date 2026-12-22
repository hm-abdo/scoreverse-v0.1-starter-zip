import Foundation

/// What the library screen should show, and in which order.
public struct LibraryQuery: Equatable, Sendable {
    public enum Scope: Hashable, Sendable {
        case all
        case favorites
        case collection(UUID)
    }

    public enum Sort: String, CaseIterable, Identifiable, Sendable {
        case dateAdded, lastOpened, title, composer
        public var id: Self { self }
    }

    public var text = ""
    public var scope = Scope.all
    public var sort = Sort.dateAdded

    public init() {}

    public func apply(to scores: [ScoreDocument], collections: [ScoreCollection]) -> [ScoreDocument] {
        let words = Self.fold(text).split(whereSeparator: \.isWhitespace)
        var members: Set<UUID> = []
        if case .collection(let id) = scope {
            members = collections.first { $0.id == id }?.scoreIDs ?? []
        }
        return scores.filter { score in
            switch scope {
            case .all: break
            case .favorites: guard score.isFavorite else { return false }
            case .collection: guard members.contains(score.id) else { return false }
            }
            guard !words.isEmpty else { return true }
            let haystack = Self.fold([score.title, score.composer, score.arranger, score.instrument, score.musicalKey]
                .joined(separator: "\n"))
            return words.allSatisfy { haystack.contains($0) }
        }
        .sorted(by: isBefore)
    }

    private func isBefore(_ a: ScoreDocument, _ b: ScoreDocument) -> Bool {
        switch sort {
        case .dateAdded:
            if a.dateAdded != b.dateAdded { return a.dateAdded > b.dateAdded }
        case .lastOpened:
            let (x, y) = (a.lastOpened ?? .distantPast, b.lastOpened ?? .distantPast)
            if x != y { return x > y }
        case .title:
            break
        case .composer:
            // Scores without a composer go last.
            if a.composer.isEmpty != b.composer.isEmpty { return b.composer.isEmpty }
            let (x, y) = (Self.fold(a.composer), Self.fold(b.composer))
            if x != y { return x < y }
        }
        let (x, y) = (Self.fold(a.title), Self.fold(b.title))
        return x != y ? x < y : a.id.uuidString < b.id.uuidString
    }

    /// Ignores case and accents, so "faure" finds "Fauré".
    private static func fold(_ string: String) -> String {
        string.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: nil)
    }
}
