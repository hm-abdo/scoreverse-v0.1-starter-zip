import Combine
import ScoreverseCore
import UIKit

/// The pages of a scan that is not saved yet. Photos are kept in a temporary
/// folder and removed when the scanner closes.
@MainActor
final class ScannerModel: ObservableObject {
    @Published var pages: [ScanPage] = []
    @Published var errorMessage: String?
    @Published private(set) var isWorking = false
    private let folder = FileManager.default.temporaryDirectory.appendingPathComponent("Scan-\(UUID().uuidString)")

    /// Photos taken by the document camera are already cropped and straight.
    func add(cropped images: [UIImage]) async {
        await add(count: images.count, findsPaper: false) { images[$0].jpegData(compressionQuality: 0.9) }
    }

    /// Photos from the library: the paper still has to be found.
    func add(photos: [Data]) async {
        await add(count: photos.count, findsPaper: true) { photos[$0] }
    }

    private func add(count: Int, findsPaper: Bool, data: @escaping @Sendable (Int) -> Data?) async {
        isWorking = true
        defer { isWorking = false }
        let folder = self.folder
        for index in 0..<count {
            do {
                let page = try await Task.detached(priority: .userInitiated) {
                    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
                    let url = folder.appendingPathComponent(UUID().uuidString)
                    guard let data = data(index) else { throw ScanProcessor.Failure.unreadable }
                    try data.write(to: url)
                    var page = ScanPage(photo: url)
                    let photo = try ScanProcessor.image(at: url, maxSize: 1600)
                    if findsPaper { page.corners = ScanProcessor.corners(in: photo) }
                    return page
                }.value
                pages.append(page)
            } catch {
                errorMessage = error.localizedDescription
            }
        }
    }

    func move(_ page: ScanPage, by offset: Int) {
        guard let index = pages.firstIndex(where: { $0.id == page.id }), pages.indices.contains(index + offset) else { return }
        pages.swapAt(index, index + offset)
    }

    func delete(_ page: ScanPage) {
        pages.removeAll { $0.id == page.id }
        try? FileManager.default.removeItem(at: page.photo)
    }

    /// Makes the PDF and puts it in the library. True when that worked.
    func save(title: String, to library: ScoreLibraryStore) async -> Bool {
        isWorking = true
        defer { isWorking = false }
        let name = title.components(separatedBy: CharacterSet(charactersIn: "/\\:")).joined(separator: "-")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        let url = folder.appendingPathComponent("\(name.isEmpty ? "Scan" : String(name.prefix(80))).pdf")
        do {
            let pages = self.pages
            try await Task.detached(priority: .userInitiated) { try ScanProcessor.writePDF(pages, to: url) }.value
        } catch {
            errorMessage = error.localizedDescription
            return false
        }
        let before = library.scores.count
        await library.importPDFs(from: [url])
        if library.scores.count > before { return true }
        // The library reports on its own screen, which the scanner covers.
        errorMessage = library.notice?.message ?? "The scan could not be added to the library."
        library.notice = nil
        return false
    }

    func removeFiles() {
        try? FileManager.default.removeItem(at: folder)
    }
}
