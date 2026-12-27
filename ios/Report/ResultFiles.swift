// 정본: design/BATTLE-CANON.md 치트 검증판
// 결과를 앱의 Documents 에 적고 같은 말을 콘솔에 낸다. 맥은 scripts/device.mjs 로 파일을 가져간다.
import Foundation

final class ResultFiles {
    private let run: RunOptions, began = Date(), folder = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
    private var device: [[String: Any]] = [], lines: [String] = []
    /// 앱의 기록에 함께 적을 것. 부른 파일과 없는 파일, 프로세스 번호다.
    var more: () -> [String: Any] = { [:] }

    init(run: RunOptions) { self.run = run }
    private var seconds: Double { Date().timeIntervalSince(began) }

    /// 10초마다, 그리고 보고를 받을 때마다 기기의 상태를 적는다.
    func note() { device.append(DeviceState.now(at: seconds)); keep() }
    func say(_ kind: String, _ text: String) {
        let time = String(format: "%.1f", seconds)
        lines.append("\(time) \(kind) \(text)")
        print("[\(kind)] \(time) \(text.prefix(400))")
        fflush(stdout)
        keep()
    }
    /// 페이지가 보낸 결과. 받을 때마다 통째로 다시 적고, 끝났으면 콘솔에 `[끝]` 을 낸다.
    func report(_ text: String) {
        write("\(run.name).json", text)
        note()
        print("[보고] \(String(format: "%.1f", seconds)) \(text.count)자")
        if text.range(of: "\"complete\":\\s*true", options: .regularExpression) != nil { print("[끝] \(String(format: "%.1f", seconds))") }
        fflush(stdout)
    }
    private func keep() {
        var whole: [String: Any] = ["name": run.name, "arguments": run.values, "device": device, "lines": lines]
        whole.merge(more()) { $1 }
        if let data = try? JSONSerialization.data(withJSONObject: whole, options: [.sortedKeys]) { write("\(run.name)-app.json", String(decoding: data, as: UTF8.self)) }
    }
    private func write(_ name: String, _ text: String) { try? text.write(to: folder.appendingPathComponent(name), atomically: true, encoding: .utf8) }
}
