import PDFKit
import PencilKit
import ScoreverseCore
import UIKit

/// Gives PDFKit one canvas per visible page, and loads and autosaves the ink.
@MainActor
final class AnnotationController: NSObject {
    private let scoreID: UUID
    private let store: AnnotationStore
    private let onError: (String) -> Void
    private let toolPicker = PKToolPicker()

    private var canvases: [Int: PageCanvasView] = [:]
    private var unsavedPages: Set<Int> = []
    /// Pages whose stored ink could not be read. They stay locked so that new
    /// ink never replaces a file that might still be recoverable.
    private var lockedPages: Set<Int> = []
    private var autosave: Task<Void, Never>?

    private var isAnnotating = false
    private var drawWithFinger = true

    init(scoreID: UUID, store: AnnotationStore, onError: @escaping (String) -> Void) {
        self.scoreID = scoreID
        self.store = store
        self.onError = onError
    }

    func configure(isAnnotating: Bool, drawWithFinger: Bool, pdfView: PDFView) {
        guard isAnnotating != self.isAnnotating || drawWithFinger != self.drawWithFinger else { return }
        self.isAnnotating = isAnnotating
        self.drawWithFinger = drawWithFinger
        pdfView.isInMarkupMode = isAnnotating
        canvases.values.forEach(applyMode)

        toolPicker.setVisible(isAnnotating, forFirstResponder: pdfView)
        if isAnnotating {
            pdfView.becomeFirstResponder()
        } else {
            pdfView.resignFirstResponder()
            saveAll()
        }
    }

    func clearPage(_ pageIndex: Int) {
        guard !lockedPages.contains(pageIndex), let canvas = canvases[pageIndex] else { return }
        canvas.drawing = PKDrawing()
        unsavedPages.insert(pageIndex)
        saveAll()
    }

    func saveAll() {
        autosave?.cancel()
        for pageIndex in unsavedPages {
            if let canvas = canvases[pageIndex] { save(canvas) }
        }
    }

    func canvas(forPage pageIndex: Int) -> PageCanvasView {
        if let existing = canvases[pageIndex] { return existing }
        let canvas = PageCanvasView(pageIndex: pageIndex)
        do {
            if let stored = try store.load(scoreID: scoreID, pageIndex: pageIndex) {
                try canvas.restore(stored)
            }
            lockedPages.remove(pageIndex)
        } catch {
            lockedPages.insert(pageIndex)
            onError("The annotations on page \(pageIndex + 1) could not be read. The file was left as it is, and drawing on this page is turned off.")
        }
        canvas.delegate = self
        canvas.tool = toolPicker.selectedTool
        toolPicker.addObserver(canvas)
        canvases[pageIndex] = canvas
        applyMode(to: canvas)
        return canvas
    }

    private func applyMode(to canvas: PageCanvasView) {
        canvas.isUserInteractionEnabled = isAnnotating && !lockedPages.contains(canvas.pageIndex)
        canvas.drawingPolicy = drawWithFinger ? .anyInput : .pencilOnly
    }

    private func save(_ canvas: PageCanvasView) {
        let pageIndex = canvas.pageIndex
        guard unsavedPages.contains(pageIndex), !lockedPages.contains(pageIndex) else { return }
        do {
            switch canvas.snapshot() {
            case .notReady: return
            case .empty: try store.save(nil, scoreID: scoreID, pageIndex: pageIndex)
            case .ink(let annotation): try store.save(annotation, scoreID: scoreID, pageIndex: pageIndex)
            }
            unsavedPages.remove(pageIndex)
        } catch {
            onError("The annotations on page \(pageIndex + 1) could not be saved: \(error.localizedDescription)")
        }
    }

    private func scheduleAutosave() {
        autosave?.cancel()
        autosave = Task { [weak self] in
            try? await Task.sleep(for: .seconds(1))
            guard !Task.isCancelled else { return }
            self?.saveAll()
        }
    }
}

extension AnnotationController: PKCanvasViewDelegate {
    func canvasViewDrawingDidChange(_ canvasView: PKCanvasView) {
        guard let canvas = canvasView as? PageCanvasView else { return }
        unsavedPages.insert(canvas.pageIndex)
        scheduleAutosave()
    }
}

extension AnnotationController: PDFPageOverlayViewProvider {
    func pdfView(_ view: PDFView, overlayViewFor page: PDFPage) -> UIView? {
        guard let index = view.document?.index(for: page), index != NSNotFound else { return nil }
        return canvas(forPage: index)
    }

    func pdfView(_ pdfView: PDFView, willEndDisplayingOverlayView overlayView: UIView, for page: PDFPage) {
        guard let canvas = overlayView as? PageCanvasView else { return }
        save(canvas)
        // Free the memory of off-screen pages, unless their ink is still unsaved.
        guard !unsavedPages.contains(canvas.pageIndex) else { return }
        toolPicker.removeObserver(canvas)
        canvases[canvas.pageIndex] = nil
    }
}
