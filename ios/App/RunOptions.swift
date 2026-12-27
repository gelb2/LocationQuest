// 정본: design/BATTLE-CANON.md 치트 검증판
// 실행 인자로 받은 조건. `--이름=값` 꼴이다. WebHost/start.js 도 같은 값을 읽는다.
import Foundation

struct RunOptions {
    private(set) var values: [String: String] = [:]

    init(_ arguments: [String]) {
        for each in arguments.dropFirst() where each.hasPrefix("--") {
            let parts = each.dropFirst(2).split(separator: "=", maxSplits: 1).map(String.init)
            if let name = parts.first { values[name] = parts.count > 1 ? parts[1] : "1" }
        }
    }
    func text(_ name: String, _ plain: String) -> String { values[name] ?? plain }

    /// 결과 파일의 이름.
    var name: String { text("name", "run") }
    /// 묶음에 든 판의 이름. 없으면 묶음의 첫 판을 연다.
    var build: String? { values["build"] }
    /// 여는 주소의 뒤쪽. 자리와 시각, 씨앗을 고정한다.
    var query: String { "city=seoul&view=3d&battle=1&light=day&debug&region=\(text("region", "yongsan"))&at=\(text("at", "37.566344,126.990997"))&clock=\(text("clock", "14:00"))&seed=\(text("seed", "2"))" }
    /// 웹에 넘기는 글.
    var json: String { (try? JSONSerialization.data(withJSONObject: values, options: [.sortedKeys])).map { String(decoding: $0, as: UTF8.self) } ?? "{}" }
}
