import ScoreverseCore
import SwiftUI

struct ScoreReaderView: View {
    let score: ScoreDocument
    @StateObject private var model: ReaderModel
    @AppStorage(SettingsKey.drawWithFinger) private var drawWithFinger = true
    @Environment(\.scenePhase) private var scenePhase
    @State private var isAnnotating = false
    @State private var confirmingClear = false

    init(score: ScoreDocument, fileURL: URL, annotations: AnnotationStore) {
        self.score = score
        _model = StateObject(wrappedValue: ReaderModel(score: score, fileURL: fileURL, annotations: annotations))
    }

    var body: some View {
        Group {
            if model.document == nil {
                ContentUnavailableView(
                    "This score can’t be opened",
                    systemImage: "exclamationmark.triangle",
                    description: Text("The PDF is missing or damaged. Delete it from the library and import it again.")
                )
            } else {
                PDFReaderView(model: model, isAnnotating: isAnnotating, drawWithFinger: drawWithFinger)
                    .ignoresSafeArea(edges: .bottom)
            }
        }
        .navigationTitle(score.title)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(.hidden, for: .tabBar)
        .toolbar { if model.document != nil { controls } }
        .onDisappear { model.annotations.saveAll() }
        .onChange(of: scenePhase) { _, phase in
            if phase != .active { model.annotations.saveAll() }
        }
        .alert("Clear page \(model.pageIndex + 1)?", isPresented: $confirmingClear) {
            Button("Clear", role: .destructive) { model.annotations.clearPage(model.pageIndex) }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text("All annotations on this page will be erased.")
        }
        .alert(
            "Annotations",
            isPresented: Binding(get: { model.errorMessage != nil }, set: { if !$0 { model.errorMessage = nil } })
        ) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(model.errorMessage ?? "")
        }
    }

    @ToolbarContentBuilder
    private var controls: some ToolbarContent {
        ToolbarItemGroup(placement: .topBarTrailing) {
            Button { model.turnPage(by: -1) } label: {
                Label("Previous page", systemImage: "chevron.up")
            }
            .disabled(model.pageIndex == 0)

            Text("\(model.pageIndex + 1) / \(model.pageCount)")
                .monospacedDigit()
                .accessibilityLabel("Page \(model.pageIndex + 1) of \(model.pageCount)")

            Button { model.turnPage(by: 1) } label: {
                Label("Next page", systemImage: "chevron.down")
            }
            .disabled(model.pageIndex >= model.pageCount - 1)

            if isAnnotating {
                Button { confirmingClear = true } label: {
                    Label("Clear page", systemImage: "trash")
                }
            }

            Button { isAnnotating.toggle() } label: {
                Label(
                    isAnnotating ? "Stop annotating" : "Annotate",
                    systemImage: isAnnotating ? "pencil.tip.crop.circle.fill" : "pencil.tip.crop.circle"
                )
            }
        }
    }
}
