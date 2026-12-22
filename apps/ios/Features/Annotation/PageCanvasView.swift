import PencilKit
import ScoreverseCore
import UIKit

/// A transparent drawing canvas that PDFKit lays over one page. It moves and
/// zooms with that page.
final class PageCanvasView: PKCanvasView {
    let pageIndex: Int
    /// Ink waiting for the canvas to get its size, because placing it needs one.
    private var pending: (ink: PKDrawing, annotation: PageAnnotation)?
    private var lastSize: CGSize = .zero

    init(pageIndex: Int) {
        self.pageIndex = pageIndex
        super.init(frame: .zero)
        backgroundColor = .clear
        isOpaque = false
        isScrollEnabled = false
        // Keep ink colours as drawn: the paper stays white in dark mode too.
        overrideUserInterfaceStyle = .light
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("PageCanvasView is created in code") }

    func restore(_ annotation: PageAnnotation) throws {
        pending = (try PKDrawing(data: annotation.drawing), annotation)
        setNeedsLayout()
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        let size = bounds.size
        guard size.width > 0, size.height > 0, size != lastSize else { return }
        let previous = lastSize
        lastSize = size

        if let pending {
            self.pending = nil
            let scale = pending.annotation.scale(toWidth: size.width, height: size.height)
            drawing = pending.ink.transformed(using: CGAffineTransform(scaleX: scale.x, y: scale.y))
        } else if previous != .zero, !drawing.strokes.isEmpty {
            drawing = drawing.transformed(using: CGAffineTransform(
                scaleX: size.width / previous.width,
                y: size.height / previous.height
            ))
        }
    }

    enum Snapshot {
        /// Stored ink has not been placed yet, so there is nothing safe to save.
        case notReady
        case empty
        case ink(PageAnnotation)
    }

    func snapshot() -> Snapshot {
        guard pending == nil, lastSize != .zero else { return .notReady }
        guard !drawing.strokes.isEmpty else { return .empty }
        return .ink(PageAnnotation(
            canvasWidth: lastSize.width,
            canvasHeight: lastSize.height,
            drawing: drawing.dataRepresentation()
        ))
    }
}
