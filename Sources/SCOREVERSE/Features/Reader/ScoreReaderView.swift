import SwiftUI
import PDFKit
import PencilKit

struct ScoreReaderView: View {
    let score: ScoreDocument
    @EnvironmentObject private var library: ScoreLibraryStore
    @State private var drawing = PKDrawing()
    @State private var showInk = false
    @State private var showInkPicker = false

    var body: some View {
        ZStack {
            Color(red: 0.035, green: 0.04, blue: 0.06).ignoresSafeArea()
            PDFDocumentView(url: library.fileURL(for: score))
                .ignoresSafeArea(edges: .bottom)
            if showInk {
                PencilCanvas(drawing: $drawing)
                    .ignoresSafeArea(edges: .bottom)
            }
        }
        .navigationTitle(score.title)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItemGroup(placement: .topBarTrailing) {
                Button {
                    showInk.toggle()
                } label: {
                    Label(showInk ? "Stop annotating" : "Annotate", systemImage: "pencil.tip.crop.circle")
                }
                .tint(showInk ? .orange : .accentColor)
                Button {
                    showInkPicker = true
                } label: {
                    Image(systemName: "pencil.tip")
                }
                .disabled(!showInk)
            }
        }
        .sheet(isPresented: $showInkPicker) {
            NavigationStack {
                VStack(spacing: 18) {
                    Text("Annotation tools")
                        .font(.title2.bold())
                    Text("Draw directly over the score with Apple Pencil or your finger. The drawing can be cleared or saved as an annotation file.")
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)
                    Button("Clear current drawing", role: .destructive) { drawing = PKDrawing() }
                    Button("Save annotation") { saveDrawing(); showInkPicker = false }
                        .buttonStyle(.borderedProminent)
                }
                .padding(28)
                .navigationTitle("Annotations")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar { ToolbarItem(placement: .topBarTrailing) { Button("Done") { showInkPicker = false } } }
            }
            .presentationDetents([.medium])
        }
    }

    private func saveDrawing() {
        let folder = library.documentsDirectory.appendingPathComponent("Annotations", isDirectory: true)
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let url = folder.appendingPathComponent("\(score.id.uuidString).drawing")
        try? drawing.dataRepresentation().write(to: url, options: .atomic)
    }
}

private struct PDFDocumentView: UIViewRepresentable {
    let url: URL

    func makeUIView(context: Context) -> PDFView {
        let view = PDFView()
        view.autoScales = true
        view.displayMode = .singlePageContinuous
        view.displayDirection = .vertical
        view.backgroundColor = UIColor(white: 0.12, alpha: 1)
        view.usePageViewController(true, withViewOptions: nil)
        view.document = PDFDocument(url: url)
        return view
    }

    func updateUIView(_ uiView: PDFView, context: Context) {
        if uiView.document?.documentURL != url {
            uiView.document = PDFDocument(url: url)
        }
    }
}

private struct PencilCanvas: UIViewRepresentable {
    @Binding var drawing: PKDrawing

    func makeUIView(context: Context) -> PKCanvasView {
        let canvas = PKCanvasView()
        canvas.backgroundColor = .clear
        canvas.isOpaque = false
        canvas.drawingPolicy = .anyInput
        canvas.tool = PKInkingTool(.pen, color: .systemRed, width: 3)
        canvas.delegate = context.coordinator
        canvas.drawing = drawing
        return canvas
    }

    func updateUIView(_ uiView: PKCanvasView, context: Context) {
        if uiView.drawing != drawing { uiView.drawing = drawing }
    }

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    final class Coordinator: NSObject, PKCanvasViewDelegate {
        var parent: PencilCanvas
        init(_ parent: PencilCanvas) { self.parent = parent }
        func canvasViewDrawingDidChange(_ canvasView: PKCanvasView) {
            parent.drawing = canvasView.drawing
        }
    }
}
