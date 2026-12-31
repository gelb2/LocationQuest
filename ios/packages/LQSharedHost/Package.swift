// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "LQSharedHost",
    platforms: [.iOS(.v17)],
    products: [.library(name: "LQSharedHost", type: .static, targets: ["LQSharedHost"])],
    targets: [
        .target(
            name: "LQSharedHost",
            publicHeadersPath: "include",
            cxxSettings: [.unsafeFlags(["-fobjc-arc"])],
            linkerSettings: [
                .linkedFramework("CoreGraphics"),
                .linkedFramework("Foundation"),
                .linkedFramework("GameController"),
                .linkedFramework("UIKit"),
                .linkedFramework("WebKit"),
                .linkedLibrary("objc")
            ]
        )
    ]
)
