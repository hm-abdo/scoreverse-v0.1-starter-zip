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

    /// Moves by about one screen, for pedals and head movements.
    func turn(forward: Bool) {
        guard let scrollView else { return }
        let (top, bottom) = range(of: scrollView)
        let insets = scrollView.adjustedContentInset
        let target = AutoScroll.turned(
            from: isRunning ? position : scrollView.contentOffset.y, forward: forward,
            top: top, bottom: bottom, visible: scrollView.bounds.height - insets.top - insets.bottom
        )
        if isRunning {
            position = target
        } else {
            scrollView.setContentOffset(CGPoint(x: scrollView.contentOffset.x, y: target), animated: true)
        }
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

/// Finds the UIKit scroll view around a SwiftUI view, since iOS 17 offers no other
/// way to scroll to an exact position. It also hears page-turn pedals.
struct SongScrollConnector: UIViewRepresentable {
    let scroller: SongScroller
    /// False while a window is open, so that typing goes there.
    let acceptsKeys: Bool
    let pedalMapping: PedalMapping
    let onCommand: (ReaderCommand) -> Void

    func makeUIView(context: Context) -> ConnectorView { ConnectorView(scroller: scroller) }

    func updateUIView(_ view: ConnectorView, context: Context) {
        view.onCommand = onCommand
        view.pedalMapping = pedalMapping
        view.acceptsKeys = acceptsKeys
    }

    final class ConnectorView: UIView {
        var onCommand: (ReaderCommand) -> Void = { _ in }
        var pedalMapping = PedalMapping.standard
        var acceptsKeys = true {
            didSet { if acceptsKeys, !oldValue { takeFocus() } }
        }
        private let scroller: SongScroller

        init(scroller: SongScroller) {
            self.scroller = scroller
            super.init(frame: .zero)
        }

        required init?(coder: NSCoder) { fatalError("Not used") }

        override var canBecomeFirstResponder: Bool { true }

        override func didMoveToWindow() {
            super.didMoveToWindow()
            guard window != nil else { return }
            var view = superview
            while let current = view, !(current is UIScrollView) { view = current.superview }
            scroller.scrollView = view as? UIScrollView
            takeFocus()
        }

        private func takeFocus() {
            // Wait for a closing dialog to give the focus back first.
            DispatchQueue.main.async { [weak self] in
                guard let self, self.window != nil, self.acceptsKeys else { return }
                self.becomeFirstResponder()
            }
        }

        override var keyCommands: [UIKeyCommand]? {
            acceptsKeys ? pedalMapping.keyCommands(action: #selector(pedalPressed)) : nil
        }

        @objc private func pedalPressed(_ sender: UIKeyCommand) {
            if let command = pedalMapping.command(for: sender) { onCommand(command) }
        }
    }
}

/// Starts and stops the scrolling, and sets how long the song lasts.
struct SongScrollBar: View {
    @ObservedObject var scroller: SongScroller
    @Binding var duration: TimeInterval
    let onToggle: () -> Void
    let onHandsFree: () -> Void
    @EnvironmentObject private var handsFree: HandsFreeController

    var body: some View {
        HStack {
            Button(action: onToggle) {
                Label(scroller.isRunning ? "Pause" : "Scroll", systemImage: scroller.isRunning ? "pause.fill" : "play.fill")
                    .frame(minWidth: 80)
            }
            .buttonStyle(.borderedProminent)
            .accessibilityLabel(scroller.isRunning ? "Stop scrolling" : "Start scrolling")
            Button(action: onHandsFree) {
                Image(systemName: "face.smiling").frame(width: 20, height: 20)
            }
            .buttonStyle(.bordered)
            .tint(handsFree.isOn ? .green : nil)
            .accessibilityLabel(handsFree.isOn ? "Turn off hands-free" : "Turn pages with your head")
            Spacer()
            Stepper(value: $duration, in: 10...3_600, step: 5) {
                Text(SongText.durationText(duration))
                    .monospacedDigit()
                    .accessibilityLabel("Length \(SongText.durationText(duration))")
            }
            .fixedSize()
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 10)
        .background(.bar)
    }
}
