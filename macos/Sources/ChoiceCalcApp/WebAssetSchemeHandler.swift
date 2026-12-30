import Foundation
import WebKit

/// Serves the bundled web application under a stable custom origin (`choicecalc://app/*`)
/// so `localStorage`, audio, and canvas work identically to HTTPS without starting a local port.
final class WebAssetSchemeHandler: NSObject, WKURLSchemeHandler, @unchecked Sendable {
    let webRootURL: URL

    init(webRootURL: URL) {
        self.webRootURL = webRootURL.standardizedFileURL
        super.init()
    }

    static func resolveWebRoot() -> URL {
        // 1. Packaged .app bundle: Contents/Resources/web
        if let resourceURL = Bundle.main.resourceURL {
            let bundled = resourceURL.appendingPathComponent("web", isDirectory: true)
            if FileManager.default.fileExists(atPath: bundled.appendingPathComponent("index.html").path) {
                return bundled.standardizedFileURL
            }
        }
        // 2. Fallback for `swift run` during development (workspace root)
        let cwd = URL(fileURLWithPath: FileManager.default.currentDirectoryPath, isDirectory: true)
        if FileManager.default.fileExists(atPath: cwd.appendingPathComponent("index.html").path) {
            return cwd.standardizedFileURL
        }
        let parent = cwd.deletingLastPathComponent()
        return parent.standardizedFileURL
    }

    func webView(_ webView: WKWebView, start urlSchemeTask: any WKURLSchemeTask) {
        guard let requestURL = urlSchemeTask.request.url else {
            urlSchemeTask.didFailWithError(URLError(.badURL))
            return
        }

        var relativePath = requestURL.path
        if relativePath.isEmpty || relativePath == "/" {
            relativePath = "/index.html"
        }
        if relativePath.hasPrefix("/") {
            relativePath.removeFirst()
        }

        // Prevent path traversal outside webRootURL
        let candidate = webRootURL.appendingPathComponent(relativePath).standardizedFileURL
        let rootPrefix = webRootURL.path.hasSuffix("/") ? webRootURL.path : webRootURL.path + "/"
        guard candidate.path == webRootURL.path || candidate.path.hasPrefix(rootPrefix) else {
            sendError(urlSchemeTask, statusCode: 403, message: "Forbidden")
            return
        }

        guard let data = try? Data(contentsOf: candidate) else {
            sendError(urlSchemeTask, statusCode: 404, message: "Not Found: \(relativePath)")
            return
        }

        let mimeType = Self.mimeType(for: candidate.pathExtension.lowercased())
        let headers: [String: String] = [
            "Content-Type": mimeType,
            "Content-Length": "\(data.count)",
            "Cache-Control": "no-cache"
        ]
        guard let response = HTTPURLResponse(
            url: requestURL,
            statusCode: 200,
            httpVersion: "HTTP/1.1",
            headerFields: headers
        ) else {
            urlSchemeTask.didFailWithError(URLError(.cannotParseResponse))
            return
        }

        urlSchemeTask.didReceive(response)
        urlSchemeTask.didReceive(data)
        urlSchemeTask.didFinish()
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: any WKURLSchemeTask) {
        // Synchronous in-memory asset responses complete immediately; nothing to cancel.
    }

    private func sendError(_ task: any WKURLSchemeTask, statusCode: Int, message: String) {
        guard let url = task.request.url else {
            task.didFailWithError(URLError(.badURL))
            return
        }
        let body = Data(message.utf8)
        let response = HTTPURLResponse(
            url: url,
            statusCode: statusCode,
            httpVersion: "HTTP/1.1",
            headerFields: [
                "Content-Type": "text/plain; charset=utf-8",
                "Content-Length": "\(body.count)"
            ]
        )!
        task.didReceive(response)
        task.didReceive(body)
        task.didFinish()
    }

    private static func mimeType(for ext: String) -> String {
        switch ext {
        case "html", "htm": return "text/html; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "js", "mjs": return "application/javascript; charset=utf-8"
        case "json": return "application/json; charset=utf-8"
        case "webmanifest": return "application/manifest+json; charset=utf-8"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "ico": return "image/x-icon"
        case "woff2": return "font/woff2"
        default: return "application/octet-stream"
        }
    }
}
