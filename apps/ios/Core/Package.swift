// swift-tools-version: 5.9
import PackageDescription

// Data and file logic only. No SwiftUI, PDFKit or PencilKit here, so these
// rules can be tested quickly and without a simulator.
let package = Package(
    name: "ScoreverseCore",
    platforms: [.iOS(.v17), .macOS(.v13)],
    products: [
        .library(name: "ScoreverseCore", targets: ["ScoreverseCore"])
    ],
    targets: [
        .target(name: "ScoreverseCore"),
        .testTarget(name: "ScoreverseCoreTests", dependencies: ["ScoreverseCore"])
    ]
)
