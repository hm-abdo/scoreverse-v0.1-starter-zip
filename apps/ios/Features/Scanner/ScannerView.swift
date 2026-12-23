import PhotosUI
import ScoreverseCore
import SwiftUI
import VisionKit

/// Turns paper into a PDF score: take or choose photos, check the pages, save.
struct ScannerView: View {
    @EnvironmentObject private var library: ScoreLibraryStore
    @Environment(\.dismiss) private var dismiss
    @StateObject private var model = ScannerModel()
    @State private var title = ""
    @State private var showingCamera = false
    @State private var choosing: [PhotosPickerItem] = []
    @State private var editing: ScanPage?
    @State private var confirmingDiscard = false

    private let columns = [GridItem(.adaptive(minimum: 150, maximum: 240), spacing: 18)]

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 20) {
                    if model.pages.isEmpty, !model.isWorking {
                        ContentUnavailableView {
                            Label("Scan sheet music", systemImage: "doc.viewfinder")
                        } description: {
                            Text("Lay the page flat in even light. Photos stay on this device and are removed when the scan is saved.")
                        } actions: {
                            sources
                        }
                    } else {
                        TextField("Title", text: $title).textFieldStyle(.roundedBorder).font(.title3)
                        LazyVGrid(columns: columns, spacing: 20) {
                            ForEach(Array(model.pages.enumerated()), id: \.element.id) { index, page in
                                pageButton(page, number: index + 1)
                            }
                        }
                        HStack { sources }
                    }
                }
                .padding()
            }
            .background(Color(uiColor: .systemGroupedBackground))
            .overlay { if model.isWorking { ProgressView().controlSize(.large) } }
            .navigationTitle("Scan")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { if model.pages.isEmpty { dismiss() } else { confirmingDiscard = true } }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        Task { if await model.save(title: title, to: library) { dismiss() } }
                    }
                    .disabled(model.pages.isEmpty)
                }
            }
            .disabled(model.isWorking)
        }
        .interactiveDismissDisabled()
        .fullScreenCover(isPresented: $showingCamera) {
            DocumentCamera { result in
                showingCamera = false
                switch result {
                case .success(let images): Task { await model.add(cropped: images) }
                case .failure(let error): model.errorMessage = error.localizedDescription
                }
            }
            .ignoresSafeArea()
        }
        .onChange(of: choosing) { _, items in
            guard !items.isEmpty else { return }
            choosing = []
            Task { await load(items) }
        }
        .sheet(item: $editing) { page in
            ScanPageEditor(page: page) { edited in
                if let index = model.pages.firstIndex(where: { $0.id == edited.id }) { model.pages[index] = edited }
            }
        }
        .alert("Discard this scan?", isPresented: $confirmingDiscard) {
            Button("Discard", role: .destructive) { dismiss() }
            Button("Keep scanning", role: .cancel) {}
        }
        .alert("Scan", isPresented: .isPresent($model.errorMessage)) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(model.errorMessage ?? "")
        }
        .task {
            #if DEBUG
            if let photo = DemoLibrary.scanPhotoIfRequested(), model.pages.isEmpty { await model.add(photos: [photo]) }
            #endif
        }
        .onDisappear {
            // Also called when the camera covers this screen.
            if !showingCamera { model.removeFiles() }
        }
    }

    @ViewBuilder
    private var sources: some View {
        if VNDocumentCameraViewController.isSupported {
            Button { showingCamera = true } label: { Label("Use camera", systemImage: "camera") }
                .buttonStyle(.borderedProminent)
        }
        PhotosPicker(selection: $choosing, matching: .images) { Label("Choose photos", systemImage: "photo") }
            .buttonStyle(.bordered)
    }

    private func pageButton(_ page: ScanPage, number: Int) -> some View {
        Button { editing = page } label: {
            VStack {
                ScanPreview(page: page).frame(height: 210)
                Text("\(number)").font(.caption)
            }
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityAddTraits(.isButton)
        .accessibilityLabel("Scanned page \(number)")
        .contextMenu {
            Button { model.move(page, by: -1) } label: { Label("Move earlier", systemImage: "arrow.left") }
            Button { model.move(page, by: 1) } label: { Label("Move later", systemImage: "arrow.right") }
            Button(role: .destructive) { model.delete(page) } label: { Label("Delete page", systemImage: "trash") }
        }
    }

    private func load(_ items: [PhotosPickerItem]) async {
        // One at a time, because photos are large.
        for item in items {
            do {
                guard let data = try await item.loadTransferable(type: Data.self) else { throw ScanProcessor.Failure.unreadable }
                await model.add(photos: [data])
            } catch {
                model.errorMessage = error.localizedDescription
            }
        }
    }
}

/// A page as it will be saved, at screen size.
struct ScanPreview: View {
    let page: ScanPage
    @State private var image: UIImage?

    var body: some View {
        Group {
            if let image {
                Image(uiImage: image).resizable().scaledToFit().shadow(color: .black.opacity(0.2), radius: 4, y: 2)
            } else {
                ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .task(id: page) {
            let page = page
            let result = await Task.detached(priority: .userInitiated) { try? ScanProcessor.render(page, maxSize: 1000) }.value
            if !Task.isCancelled, let result { image = UIImage(cgImage: result) }
        }
    }
}

/// Corrects one page: corners, rotation and look.
private struct ScanPageEditor: View {
    @State var page: ScanPage
    let onSave: (ScanPage) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var isCropping = false
    @State private var photo: UIImage?

    var body: some View {
        NavigationStack {
            VStack(spacing: 16) {
                if isCropping {
                    if let photo { CornerEditor(photo: photo, corners: $page.corners) } else { ProgressView() }
                } else {
                    ScanPreview(page: page)
                }
                Spacer(minLength: 0)
                Picker("Look", selection: $page.look) {
                    ForEach(ScanPage.Look.allCases) { Text($0.rawValue).tag($0) }
                }
                .pickerStyle(.segmented)
                HStack {
                    Button { isCropping.toggle() } label: {
                        Label(isCropping ? "Show result" : "Adjust corners", systemImage: "crop")
                    }
                    Button { page.turns = (page.turns + 1) % 4 } label: { Label("Rotate", systemImage: "rotate.right") }
                        .disabled(isCropping)
                }
                .buttonStyle(.bordered)
            }
            .padding()
            .navigationTitle("Page")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") {
                        onSave(page)
                        dismiss()
                    }
                }
            }
        }
        // Otherwise dragging a corner down could close the sheet.
        .interactiveDismissDisabled()
        .task {
            let url = page.photo
            let result = await Task.detached { try? ScanProcessor.image(at: url, maxSize: 1600) }.value
            photo = result.map { UIImage(cgImage: $0) }
        }
    }
}

/// The photo with a handle on each corner of the paper.
private struct CornerEditor: View {
    let photo: UIImage
    @Binding var corners: PageCorners

    var body: some View {
        Image(uiImage: photo)
            .resizable()
            .scaledToFit()
            .overlay {
                GeometryReader { area in
                    let points = corners.points.map { CGPoint(x: $0.x * area.size.width, y: $0.y * area.size.height) }
                    Path { path in
                        path.addLines(points)
                        path.closeSubpath()
                    }
                    .stroke(.blue, lineWidth: 2)
                    ForEach(0..<4, id: \.self) { index in
                        Circle()
                            .fill(.blue.opacity(0.35))
                            .overlay { Circle().stroke(.white, lineWidth: 2) }
                            .frame(width: 30, height: 30)
                            // Larger than it looks, so a finger finds it easily.
                            .padding(10)
                            .contentShape(Circle())
                            .position(points[index])
                            .gesture(DragGesture(coordinateSpace: .named("photo")).onChanged { drag in
                                corners.move(index, to: .init(
                                    x: drag.location.x / area.size.width, y: drag.location.y / area.size.height
                                ))
                            })
                            .accessibilityLabel(["Top left", "Top right", "Bottom right", "Bottom left"][index] + " corner")
                    }
                }
                .coordinateSpace(.named("photo"))
            }
            .padding(20)
    }
}

/// Apple's document camera. It finds the paper and straightens it.
private struct DocumentCamera: UIViewControllerRepresentable {
    /// An empty list means the person cancelled.
    let onFinish: (Result<[UIImage], Error>) -> Void

    func makeUIViewController(context: Context) -> VNDocumentCameraViewController {
        let controller = VNDocumentCameraViewController()
        controller.delegate = context.coordinator
        return controller
    }

    func updateUIViewController(_ controller: VNDocumentCameraViewController, context: Context) {}

    func makeCoordinator() -> Coordinator { Coordinator(onFinish: onFinish) }

    final class Coordinator: NSObject, VNDocumentCameraViewControllerDelegate {
        private let onFinish: (Result<[UIImage], Error>) -> Void

        init(onFinish: @escaping (Result<[UIImage], Error>) -> Void) {
            self.onFinish = onFinish
        }

        func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFinishWith scan: VNDocumentCameraScan) {
            onFinish(.success((0..<scan.pageCount).map(scan.imageOfPage)))
        }

        func documentCameraViewControllerDidCancel(_ controller: VNDocumentCameraViewController) {
            onFinish(.success([]))
        }

        func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFailWithError error: Error) {
            onFinish(.failure(error))
        }
    }
}
