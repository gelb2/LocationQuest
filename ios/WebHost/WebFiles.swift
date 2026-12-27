// 정본: design/BATTLE-CANON.md 치트 검증판
// 웹 화면이 부르는 파일을 앱의 묶음에서 준다. 주소의 앞부분이 판의 이름이고, 내용이 같은 파일은 판이 여럿이어도 묶음에 한 벌만 있다.
// Documents/web/<판> 에 같은 이름이 있으면 그것을 먼저 준다(코드만 바꿔 다시 잴 때 쓴다).
import Foundation
import WebKit

final class WebFiles: NSObject, WKURLSchemeHandler {
    static let scheme = "lqcheat"
    /// 묶음에 든 판의 이름. 묶은 차례 그대로다.
    let builds: [String]
    private(set) var asked: [[Any]] = [], missing: [String] = []
    private var live = Set<ObjectIdentifier>()
    private let queue = DispatchQueue(label: "files", qos: .userInitiated, attributes: .concurrent), began = Date()
    private static let packed = Bundle.main.bundleURL.appendingPathComponent("web")
    private let newer = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("web")
    /// 판마다 주소와 묶음 속 파일을 잇는 표.
    private let lists: [String: [String: String]], answers: [String: String]
    private static let types = ["html": "text/html; charset=utf-8", "js": "text/javascript", "mjs": "text/javascript", "css": "text/css", "json": "application/json", "webp": "image/webp", "png": "image/png", "jpg": "image/jpeg", "svg": "image/svg+xml", "wasm": "application/wasm", "ogg": "audio/ogg", "m4a": "audio/mp4", "mp3": "audio/mpeg", "woff2": "font/woff2", "webmanifest": "application/manifest+json"]

    override init() {
        func read<Value: Decodable>(_ name: String, _ plain: Value) -> Value { (try? JSONDecoder().decode(Value.self, from: Data(contentsOf: WebFiles.packed.appendingPathComponent(name)))) ?? plain }
        let names = read("builds.json", [String]())
        builds = names
        answers = read("api.json", [String: String]())
        lists = Dictionary(uniqueKeysWithValues: names.map { ($0, read("builds/\($0).json", [String: String]())) })
    }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        let id = ObjectIdentifier(task), url = task.request.url!, path = url.path, build = url.host ?? "", range = task.request.value(forHTTPHeaderField: "Range")
        live.insert(id)
        asked.append([(Date().timeIntervalSince(began) * 10).rounded() / 10, path])
        var places = [newer.appendingPathComponent(build + path)]
        if let file = lists[build]?[path] { places.append(Self.packed.appendingPathComponent("files/" + file)) }
        let answer = answers[path] ?? (path.hasPrefix("/api/me/") ? "{\"places\":[]}" : nil)
        queue.async { [self, places] in
            var data = answer.map { Data($0.utf8) }
            for place in places where data == nil { data = try? Data(contentsOf: place, options: .mappedIfSafe) }
            var status = data == nil ? 404 : 200
            let type = answer != nil ? "application/json" : Self.types[(path as NSString).pathExtension] ?? "application/octet-stream", size = data?.count ?? 0
            var head = ["Content-Type": type, "Cache-Control": "no-cache", "Accept-Ranges": "bytes", "Access-Control-Allow-Origin": "*"], body = data ?? Data()
            if let range, let whole = data, range.hasPrefix("bytes=") {
                let ends = range.dropFirst(6).split(separator: "-", omittingEmptySubsequences: false), from = Int(ends[0]) ?? 0, to = min(ends.count > 1 ? Int(ends[1]) ?? size - 1 : size - 1, size - 1)
                if from <= to { status = 206; body = whole.subdata(in: from ..< to + 1); head["Content-Range"] = "bytes \(from)-\(to)/\(size)" }
            }
            head["Content-Length"] = String(body.count)
            let response = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: head)!
            DispatchQueue.main.async { [self] in
                if status == 404 { missing.append(path) }
                guard live.remove(id) != nil else { return }
                task.didReceive(response); task.didReceive(body); task.didFinish()
            }
        }
    }
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) { live.remove(ObjectIdentifier(task)) }
}
