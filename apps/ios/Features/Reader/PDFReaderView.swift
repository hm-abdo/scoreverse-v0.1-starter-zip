import PDFKit
import ScoreverseCore
import SwiftUI

/// Bridges Apple's PDFView, which is a UIKit view, into SwiftUI.
struct PDFReaderView: UIViewRepresentable {
    let model: ReaderModel
    let isAnnotating: Bool
    let drawWithFinger: Bool
    let acceptsKeys: Bool
    let pedalMapping: PedalMapping
    let onCommand: (ReaderCommand) -> Void

    func makeUIView(context: Context) -> PedalPDFView {
        let view = PedalPDFView()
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

    func updateUIView(_ view: PedalPDFView, context: Context) {
        view.onCommand = onCommand
        view.pedalMapping = pedalMapping
        view.acceptsKeys = acceptsKeys
        model.annotations.configure(isAnnotating: isAnnotating, drawWithFinger: drawWithFinger, pdfView: view)
    }
}

/// A PDF view that takes keyboard focus. That is what lets it hear page-turn
/// pedals, and what makes the pen palette appear.
final class PedalPDFView: PDFView {
    var onCommand: (ReaderCommand) -> Void = { _ in }
    var pedalMapping = PedalMapping.standard
    var acceptsKeys = true {
        didSet { if acceptsKeys, !oldValue { takeFocus() } }
    }

    override var canBecomeFirstResponder: Bool { true }

    override func didMoveToWindow() {
        super.didMoveToWindow()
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
        guard acceptsKeys else { return super.keyCommands }
        return pedalMapping.keyCommands(action: #selector(pedalPressed))
    }

    @objc private func pedalPressed(_ sender: UIKeyCommand) {
        if let command = pedalMapping.command(for: sender) { onCommand(command) }
    }
}
