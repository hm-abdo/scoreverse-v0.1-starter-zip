import ScoreverseCore
import SwiftUI

/// All pages as thumbnails, with bookmarks listed first.
struct PageOverviewView: View {
    let pageCount: Int
    let currentPage: Int
    let bookmarks: [Bookmark]
    let annotatedPages: Set<Int>
    let thumbnailer: PageThumbnailer
    let onSelect: (Int) -> Void
    @Environment(\.dismiss) private var dismiss

    private let columns = [GridItem(.adaptive(minimum: 100, maximum: 160), spacing: 16)]

    var body: some View {
        NavigationStack {
            ScrollViewReader { proxy in
                ScrollView {
                    VStack(alignment: .leading, spacing: 16) {
                        if !bookmarks.isEmpty {
                            Text("Bookmarks").font(.headline)
                            ForEach(bookmarks) { bookmark in
                                Button { select(bookmark.pageIndex) } label: {
                                    HStack {
                                        Label(bookmark.label, systemImage: "bookmark.fill")
                                        Spacer()
                                        Text("Page \(bookmark.pageIndex + 1)").foregroundStyle(.secondary)
                                    }
                                }
                            }
                            Divider()
                        }
                        LazyVGrid(columns: columns, spacing: 16) {
                            ForEach(0..<pageCount, id: \.self) { page($0) }
                        }
                    }
                    .padding()
                }
                .onAppear { proxy.scrollTo(currentPage, anchor: .center) }
            }
            .navigationTitle("Pages")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
    }

    private func page(_ index: Int) -> some View {
        Button { select(index) } label: {
            VStack(spacing: 4) {
                PageThumbnail(thumbnailer: thumbnailer, pageIndex: index)
                    .border(index == currentPage ? Color.accentColor : Color.secondary.opacity(0.3),
                            width: index == currentPage ? 3 : 1)
                HStack(spacing: 4) {
                    Text("\(index + 1)")
                    if annotatedPages.contains(index) { Image(systemName: "pencil") }
                    if isBookmarked(index) { Image(systemName: "bookmark.fill") }
                }
                .font(.caption)
            }
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityAddTraits(.isButton)
        .accessibilityLabel(description(of: index))
        .id(index)
    }

    private func isBookmarked(_ index: Int) -> Bool { bookmarks.contains { $0.pageIndex == index } }

    private func description(of index: Int) -> String {
        var parts = ["Page \(index + 1)"]
        if annotatedPages.contains(index) { parts.append("annotated") }
        if isBookmarked(index) { parts.append("bookmarked") }
        return parts.joined(separator: ", ")
    }

    private func select(_ index: Int) {
        onSelect(index)
        dismiss()
    }
}
