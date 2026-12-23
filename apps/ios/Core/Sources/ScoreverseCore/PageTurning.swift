import Foundation

/// What any page-turning device can ask for. The reader never needs to know
/// whether a tap, a pedal or a keyboard sent it.
public enum ReaderCommand: String, CaseIterable, Codable, Identifiable, Sendable {
    case nextPage, previousPage, nextScore, previousScore
    public var id: Self { self }
}

/// Keys that Bluetooth page-turn pedals send. To the iPad, a pedal is a small keyboard.
public enum PedalKey: String, CaseIterable, Codable, Identifiable, Sendable {
    case rightArrow, leftArrow, downArrow, upArrow, pageDown, pageUp, space, returnKey
    public var id: Self { self }
}

/// Which command each pedal key performs. Keys without a command do nothing.
public struct PedalMapping: Equatable, Sendable {
    public private(set) var commands: [PedalKey: ReaderCommand]

    public static let standard = PedalMapping(commands: [
        .rightArrow: .nextPage, .downArrow: .nextPage, .pageDown: .nextPage, .space: .nextPage,
        .leftArrow: .previousPage, .upArrow: .previousPage, .pageUp: .previousPage
    ])

    private init(commands: [PedalKey: ReaderCommand]) {
        self.commands = commands
    }

    public subscript(key: PedalKey) -> ReaderCommand? {
        get { commands[key] }
        set { commands[key] = newValue }
    }

    /// A text form for the settings store. Unreadable text gives the standard mapping.
    public var encoded: String {
        commands.map { "\($0.key.rawValue)=\($0.value.rawValue)" }.sorted().joined(separator: ",")
    }

    public init(encoded: String?) {
        guard let encoded else { self = .standard; return }
        var commands: [PedalKey: ReaderCommand] = [:]
        for pair in encoded.split(separator: ",") {
            let parts = pair.split(separator: "=").map(String.init)
            guard parts.count == 2, let key = PedalKey(rawValue: parts[0]),
                  let command = ReaderCommand(rawValue: parts[1]) else { self = .standard; return }
            commands[key] = command
        }
        self.init(commands: commands)
    }
}
