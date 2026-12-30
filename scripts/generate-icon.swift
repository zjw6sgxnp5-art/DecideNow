#!/usr/bin/swift
import AppKit
import CoreGraphics
import Foundation

// Renders the exact E1 · 千禧荧光 Y-Fork artwork natively via CoreGraphics so
// macOS .icns and iOS PWA PNG icons match icons/icon.svg with zero raster blur.

func makeCGColor(_ r: CGFloat, _ g: CGFloat, _ b: CGFloat, _ a: CGFloat = 1.0) -> CGColor {
    CGColor(srgbRed: r / 255.0, green: g / 255.0, blue: b / 255.0, alpha: a)
}

func renderE1Artwork(pixels: Int, roundedMask: Bool, dockPadding: Bool) -> Data? {
    let side = CGFloat(pixels)
    guard let bitmap = NSBitmapImageRep(
        bitmapDataPlanes: nil,
        pixelsWide: pixels,
        pixelsHigh: pixels,
        bitsPerSample: 8,
        samplesPerPixel: 4,
        hasAlpha: true,
        isPlanar: false,
        colorSpaceName: .deviceRGB,
        bytesPerRow: 0,
        bitsPerPixel: 0
    ), let graphics = NSGraphicsContext(bitmapImageRep: bitmap) else {
        return nil
    }

    NSGraphicsContext.saveGraphicsState()
    defer { NSGraphicsContext.restoreGraphicsState() }
    NSGraphicsContext.current = graphics

    let ctx = graphics.cgContext
    ctx.setAllowsAntialiasing(true)
    ctx.setShouldAntialias(true)
    ctx.interpolationQuality = .high
    ctx.clear(CGRect(x: 0, y: 0, width: side, height: side))

    // Use top-left coordinate space matching the 256×256 SVG viewBox
    ctx.translateBy(x: 0, y: side)
    ctx.scaleBy(x: 1, y: -1)

    let inset: CGFloat = dockPadding ? side * 0.09765 : 0
    let cardRect = CGRect(x: inset, y: inset, width: side - inset * 2, height: side - inset * 2)
    let cornerRadius: CGFloat = roundedMask ? cardRect.width * 0.225 : 0
    let cardPath = CGPath(roundedRect: cardRect, cornerWidth: cornerRadius, cornerHeight: cornerRadius, transform: nil)

    // Ambient macOS Dock drop shadow
    if dockPadding {
        ctx.saveGState()
        ctx.setShadow(
            offset: CGSize(width: 0, height: side * 0.016),
            blur: side * 0.028,
            color: makeCGColor(0, 0, 0, 0.36)
        )
        ctx.setFillColor(makeCGColor(16, 20, 27, 1))
        ctx.addPath(cardPath)
        ctx.fillPath()
        ctx.restoreGState()
    }

    ctx.saveGState()
    ctx.addPath(cardPath)
    ctx.clip()

    // Gradient background (#1E2530 -> #10141B)
    let colorSpace = CGColorSpaceCreateDeviceRGB()
    if let grad = CGGradient(
        colorsSpace: colorSpace,
        colors: [makeCGColor(30, 37, 48), makeCGColor(16, 20, 27)] as CFArray,
        locations: [0, 1]
    ) {
        ctx.drawLinearGradient(
            grad,
            start: CGPoint(x: cardRect.minX, y: cardRect.minY),
            end: CGPoint(x: cardRect.maxX, y: cardRect.maxY),
            options: []
        )
    }

    // Scale into 256×256 artboard inside cardRect
    let s = cardRect.width / 256.0
    ctx.translateBy(x: cardRect.minX, y: cardRect.minY)
    ctx.scaleBy(x: s, y: s)

    // Subtle inner rim highlight
    if roundedMask {
        let rim = CGPath(
            roundedRect: CGRect(x: 5, y: 5, width: 246, height: 246),
            cornerWidth: 51,
            cornerHeight: 51,
            transform: nil
        )
        ctx.setStrokeColor(makeCGColor(255, 255, 255, 0.11))
        ctx.setLineWidth(2.5)
        ctx.addPath(rim)
        ctx.strokePath()
    }

    // Unchosen left branch (#364152) + muted node (#262F3C)
    let leftPath = CGMutablePath()
    leftPath.move(to: CGPoint(x: 128, y: 200))
    leftPath.addLine(to: CGPoint(x: 128, y: 134))
    leftPath.addCurve(
        to: CGPoint(x: 76, y: 73),
        control1: CGPoint(x: 128, y: 108),
        control2: CGPoint(x: 106, y: 95)
    )
    ctx.setStrokeColor(makeCGColor(54, 65, 82))
    ctx.setLineWidth(18)
    ctx.setLineCap(.round)
    ctx.addPath(leftPath)
    ctx.strokePath()

    ctx.setFillColor(makeCGColor(38, 47, 60))
    ctx.fillEllipse(in: CGRect(x: 72 - 10, y: 70 - 10, width: 20, height: 20))

    // Chosen right branch (#2DF5D6 with soft phosphor glow)
    let rightPath = CGMutablePath()
    rightPath.move(to: CGPoint(x: 128, y: 200))
    rightPath.addLine(to: CGPoint(x: 128, y: 134))
    rightPath.addCurve(
        to: CGPoint(x: 180, y: 73),
        control1: CGPoint(x: 128, y: 108),
        control2: CGPoint(x: 150, y: 95)
    )

    ctx.saveGState()
    ctx.setShadow(offset: .zero, blur: 11 * s, color: makeCGColor(45, 245, 214, 0.55))
    ctx.setStrokeColor(makeCGColor(45, 245, 214))
    ctx.setLineWidth(18)
    ctx.setLineCap(.round)
    ctx.addPath(rightPath)
    ctx.strokePath()
    ctx.restoreGState()

    // Glowing amber endpoint (#FFA133) + dark inner core (#12161D)
    ctx.saveGState()
    ctx.setShadow(offset: .zero, blur: 12 * s, color: makeCGColor(255, 161, 51, 0.6))
    ctx.setFillColor(makeCGColor(255, 161, 51))
    ctx.fillEllipse(in: CGRect(x: 184 - 18, y: 70 - 18, width: 36, height: 36))
    ctx.restoreGState()

    ctx.setFillColor(makeCGColor(18, 22, 29))
    ctx.fillEllipse(in: CGRect(x: 184 - 7.5, y: 70 - 7.5, width: 15, height: 15))

    ctx.restoreGState()
    return bitmap.representation(using: .png, properties: [:])
}

func run() throws {
    let args = Array(CommandLine.arguments.dropFirst())
    guard args.count >= 1 else {
        fputs("用法：swift scripts/generate-icon.swift <output-icns-path> | --png-dir <icons-dir>\n", stderr)
        exit(1)
    }

    let fm = FileManager.default

    if args[0] == "--png-dir", args.count >= 2 {
        let dir = URL(fileURLWithPath: args[1], isDirectory: true)
        try fm.createDirectory(at: dir, withIntermediateDirectories: true)
        let targets: [(String, Int, Bool)] = [
            ("apple-touch-icon.png", 180, false),
            ("icon-192.png", 192, true),
            ("icon-512.png", 512, true)
        ]
        for (name, px, rounded) in targets {
            guard let data = renderE1Artwork(pixels: px, roundedMask: rounded, dockPadding: false) else {
                fputs("生成 \(name) 失败\n", stderr)
                exit(1)
            }
            try data.write(to: dir.appendingPathComponent(name), options: .atomic)
            print("已生成 \(name) (\(px)×\(px))")
        }
        return
    }

    let outputURL = URL(fileURLWithPath: args[0]).standardizedFileURL
    let iconsetURL = fm.temporaryDirectory.appendingPathComponent("DecideNow-\(UUID().uuidString).iconset", isDirectory: true)
    try? fm.removeItem(at: iconsetURL)
    try fm.createDirectory(at: iconsetURL, withIntermediateDirectories: true)
    defer { try? fm.removeItem(at: iconsetURL) }

    let sizes: [(String, Int)] = [
        ("icon_16x16.png", 16), ("icon_16x16@2x.png", 32),
        ("icon_32x32.png", 32), ("icon_32x32@2x.png", 64),
        ("icon_128x128.png", 128), ("icon_128x128@2x.png", 256),
        ("icon_256x256.png", 256), ("icon_256x256@2x.png", 512),
        ("icon_512x512.png", 512), ("icon_512x512@2x.png", 1024)
    ]

    for (name, px) in sizes {
        guard let data = renderE1Artwork(pixels: px, roundedMask: true, dockPadding: true) else {
            fputs("绘制 \(px)×\(px) 失败\n", stderr)
            exit(1)
        }
        try data.write(to: iconsetURL.appendingPathComponent(name), options: .atomic)
    }

    try fm.createDirectory(at: outputURL.deletingLastPathComponent(), withIntermediateDirectories: true)
    let task = Process()
    task.executableURL = URL(fileURLWithPath: "/usr/bin/iconutil")
    task.arguments = ["-c", "icns", iconsetURL.path, "-o", outputURL.path]
    try task.run()
    task.waitUntilExit()
    guard task.terminationStatus == 0 else {
        fputs("iconutil 退出码：\(task.terminationStatus)\n", stderr)
        exit(1)
    }
    print("已生成 E1 图标：\(outputURL.path)")
}

do {
    try run()
} catch {
    fputs("图标生成失败：\(error)\n", stderr)
    exit(1)
}
