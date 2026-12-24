import Foundation

/// Moves a page at an even speed, so that it takes a chosen time from top to
/// bottom. The line being sung then travels slowly down the screen and never
/// leaves it.
public enum AutoScroll {
    /// The next position after some time has passed.
    public static func next(
        from position: Double, top: Double, bottom: Double, duration: TimeInterval, elapsed: TimeInterval
    ) -> Double {
        guard bottom > top, duration > 0 else { return position }
        // After an interruption, continue from here instead of jumping ahead.
        let step = (bottom - top) / duration * min(max(elapsed, 0), 0.5)
        return min(max(position, top) + step, bottom)
    }

    /// The position one screen further or back. A fifth of the screen stays
    /// visible, so the player does not lose the line.
    public static func turned(
        from position: Double, forward: Bool, top: Double, bottom: Double, visible: Double
    ) -> Double {
        guard bottom > top else { return position }
        return min(max(position + (forward ? 0.8 : -0.8) * visible, top), bottom)
    }
}
