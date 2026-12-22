import PDFKit
import SwiftUI

/// Bridges Apple's PDFView, which is a UIKit view, into SwiftUI.
struct PDFReaderView: UIViewRepresentable {
    let model: ReaderModel
    let isAnnotating: Bool
    let drawWithFinger: Bool

    func makeUIView(context: Context) -> PDFView {
        let view = FocusablePDFView()
        view.displayMode = .singlePageContinuous
        view.displayDirection = .vertical
        view.autoScales = true
        view.backgroundColor = .secondarySystemBackground
        // The overlay provider must be set before the document.
        view.pageOverlayViewProvider = model.annotations
        view.document = model.document
        model.attach(view)
        return view
    }

    func updateUIView(_ view: PDFView, context: Context) {
        model.annotations.configure(isAnnotating: isAnnotating, drawWithFinger: drawWithFinger, pdfView: view)
    }
}

/// The pen palette only shows for a view that can take keyboard focus.
private final class FocusablePDFView: PDFView {
    override var canBecomeFirstResponder: Bool { true }
}
