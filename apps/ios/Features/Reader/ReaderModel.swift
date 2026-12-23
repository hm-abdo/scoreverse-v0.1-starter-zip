import Combine
import PDFKit
import ScoreverseCore

/// State of one open score: the document, the current page and its annotations.
@MainActor
final class ReaderModel: ObservableObject {
    @Published private(set) var pageIndex = 0
    @Published var errorMessage: String?

    let document: PDFDocument?
    let pageCount: Int
    private(set) var annotations: AnnotationController!
    private weak var pdfView: PDFView?
    private var pageChanges: AnyCancellable?

    init(score: ScoreDocument, fileURL: URL, annotations store: AnnotationStore, startPage: Int = 0) {
        document = PDFDocument(url: fileURL)
        pageCount = document?.pageCount ?? 0
        // A page past the end means the last one.
        pageIndex = max(0, min(startPage, pageCount - 1))
        annotations = AnnotationController(scoreID: score.id, store: store) { [weak self] message in
            // Errors can arise while SwiftUI or PDFKit is mid-update; report after it.
            Task { @MainActor in self?.errorMessage = message }
        }
    }

    func attach(_ view: PDFView) {
        pdfView = view
        pageChanges = NotificationCenter.default
            .publisher(for: .PDFViewPageChanged, object: view)
            .receive(on: DispatchQueue.main)
            .sink { [weak self] _ in self?.updatePageIndex() }
        // The view can only move to a page once it is on screen.
        let start = pageIndex
        if start > 0 { Task { [weak self] in self?.go(toPage: start) } }
    }

    func turnPage(by offset: Int) {
        go(toPage: pageIndex + offset)
    }

    func go(toPage target: Int) {
        guard (0..<pageCount).contains(target), let page = document?.page(at: target) else { return }
        pdfView?.go(to: page)
    }

    private func updatePageIndex() {
        guard let page = pdfView?.currentPage, let index = document?.index(for: page), index != NSNotFound else { return }
        pageIndex = index
    }
}
