import ScoreverseCore
import UIKit

/// Pedals arrive as keys. Scores and songs listen for them in the same way.
extension PedalMapping {
    func keyCommands(action: Selector) -> [UIKeyCommand] {
        commands.keys.map { key in
            let command = UIKeyCommand(input: key.input, modifierFlags: [], action: action)
            // Otherwise the system would use the arrows for scrolling.
            command.wantsPriorityOverSystemBehavior = true
            return command
        }
    }

    func command(for pressed: UIKeyCommand) -> ReaderCommand? {
        PedalKey.allCases.first { $0.input == pressed.input }.flatMap { self[$0] }
    }
}

private extension PedalKey {
    var input: String {
        switch self {
        case .rightArrow: return UIKeyCommand.inputRightArrow
        case .leftArrow: return UIKeyCommand.inputLeftArrow
        case .downArrow: return UIKeyCommand.inputDownArrow
        case .upArrow: return UIKeyCommand.inputUpArrow
        case .pageDown: return UIKeyCommand.inputPageDown
        case .pageUp: return UIKeyCommand.inputPageUp
        case .space: return " "
        case .returnKey: return "\r"
        }
    }
}
