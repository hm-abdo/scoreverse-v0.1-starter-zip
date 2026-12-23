import ScoreverseCore
import SwiftUI
import UIKit

/// Scrolls a song by itself while someone plays from it.
@MainActor
final class SongScroller: NSObject, ObservableObject {
    @Published private(set) var isRunning = false
    /// Seconds from the first line to the last.
    var duration: TimeInterval = 180

    fileprivate weak var scrollView: UIScrollView?
    private var link: CADisplayLink?
    private var lastTime: CFTimeInterval = 0
    /// Kept here because the scroll view rounds its own position to whole pixels,
    /// and slow movement would get lost in the rounding.
    private var position = 0.0

    /// Returns false when the whole song is on the screen already.
    func start() -> Bool {
        guard let scrollView, !isRunning else { return isRunning }
        let (top, bottom) = range(of: scrollView)
        guard bottom - top > 1 else { return false }
        position = scrollView.contentOffset.y
        if position >= bottom - 1 {
            position = top
            scrollView.contentOffset.y = top
        }
        lastTime = 0
        // The display link holds on to this object until `stop`.
        let link = CADisplayLink(target: self, selector: #selector(tick))
        link.add(to: .main, forMode: .common)
        self.link = link
        isRunning = true
        return true
    }

    func stop() {
        link?.invalidate()
        link = nil
        if isRunning { isRunning = false }
    }

    private func range(of view: UIScrollView) -> (top: Double, bottom: Double) {
        let insets = view.adjustedContentInset
        return (-insets.top, view.contentSize.height + insets.bottom - view.bounds.height)
    }

    @objc private func tick(_ link: CADisplayLink) {
        guard let scrollView else { return stop() }
        defer { lastTime = link.timestamp }
        // A finger wins; afterwards the song continues from where it was left.
        if scrollView.isTracking || scrollView.isDecelerating {
            position = scrollView.contentOffset.y
            return
        }
        guard lastTime > 0 else { return }
        let (top, bottom) = range(of: scrollView)
        position = AutoScroll.next(
            from: position, top: top, bottom: bottom, duration: duration, elapsed: link.timestamp - lastTime
        )
        scrollView.contentOffset.y = position
        if position >= bottom { stop() }
    }
}

/// Finds the UIKit scroll view around a SwiftUI view. iOS 17 offers no other way
/// to scroll to an exact position.
struct ScrollViewFinder: UIViewRepresentable {
    let scroller: SongScroller

    func makeUIView(context: Context) -> UIView { FinderView(scroller: scroller) }
    func updateUIView(_ view: UIView, context: Context) {}

    private final class FinderView: UIView {
        private let scroller: SongScroller

        init(scroller: SongScroller) {
            self.scroller = scroller
            super.init(frame: .zero)
            isUserInteractionEnabled = false
        }

        required init?(coder: NSCoder) { fatalError("Not used") }

        override func didMoveToWindow() {
            super.didMoveToWindow()
            guard window != nil else { return }
            var view = superview
            while let current = view, !(current is UIScrollView) { view = current.superview }
            scroller.scrollView = view as? UIScrollView
        }
    }
}

/// Starts and stops the scrolling, and sets how long the song lasts.
struct SongScrollBar: View {
    @ObservedObject var scroller: SongScroller
    @Binding var duration: TimeInterval
    let onToggle: () -> Void

    var body: some View {
        HStack {
            Button(action: onToggle) {
                Label(scroller.isRunning ? "Pause" : "Scroll", systemImage: scroller.isRunning ? "pause.fill" : "play.fill")
                    .frame(minWidth: 80)
            }
            .buttonStyle(.borderedProminent)
            .accessibilityLabel(scroller.isRunning ? "Stop scrolling" : "Start scrolling")
            Spacer()
            Stepper(value: $duration, in: 10...3_600, step: 5) {
                Text("Length \(SongText.durationText(duration))").monospacedDigit()
            }
            .fixedSize()
        }
        .padding(.horizontal, 24)
        .padding(.vertical, 10)
        .background(.bar)
    }
}
