import Foundation

/// The scores open side by side in the reader, each with its own page.
/// With one score there is nothing to switch between, so it is simply replaced.
public struct ScoreTabs: Codable, Equatable, Sendable {
    public struct Tab: Codable, Equatable, Identifiable, Sendable {
        public let id: UUID
        public var pageIndex: Int
    }

    public private(set) var tabs: [Tab] = []
    public private(set) var selectedID: UUID?

    public init() {}

    /// Unreadable text gives no tabs.
    public init(encoded: String?) {
        if let data = encoded?.data(using: .utf8), let tabs = try? JSONDecoder().decode(Self.self, from: data) {
            self = tabs
        }
    }

    public var encoded: String {
        (try? JSONEncoder().encode(self)).map { String(decoding: $0, as: UTF8.self) } ?? ""
    }

    public var selected: Tab? { tabs.first { $0.id == selectedID } }

    /// Opens a score from the library. Several open tabs are kept; a single one is replaced.
    public mutating func open(_ id: UUID) {
        if tabs.count < 2 { tabs = [] }
        add(id)
    }

    /// Opens a score next to the others, or returns to it if it is open already.
    public mutating func add(_ id: UUID) {
        if !tabs.contains(where: { $0.id == id }) { tabs.append(Tab(id: id, pageIndex: 0)) }
        selectedID = id
    }

    /// Closes a tab, and shows its neighbour if it was in front. The last one stays.
    public mutating func close(_ id: UUID) {
        guard tabs.count > 1, let index = tabs.firstIndex(where: { $0.id == id }) else { return }
        tabs.remove(at: index)
        if selectedID == id { selectedID = tabs[min(index, tabs.count - 1)].id }
    }

    public mutating func setPage(_ pageIndex: Int, for id: UUID) {
        guard let index = tabs.firstIndex(where: { $0.id == id }) else { return }
        tabs[index].pageIndex = pageIndex
    }

    /// Forgets scores that are no longer in the library.
    public mutating func keepOnly(_ existing: Set<UUID>) {
        tabs.removeAll { !existing.contains($0.id) }
        if selected == nil { selectedID = tabs.first?.id }
    }
}
