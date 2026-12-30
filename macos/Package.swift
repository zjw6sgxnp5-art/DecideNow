// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "ChoiceCalcMac",
    platforms: [.macOS(.v14)],
    products: [
        .executable(name: "ChoiceCalcApp", targets: ["ChoiceCalcApp"])
    ],
    targets: [
        .executableTarget(name: "ChoiceCalcApp")
    ]
)
