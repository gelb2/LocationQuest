// 정본: design/BATTLE-CANON.md 치트 검증판
// 맥에서 iPad 앱으로 돌 때 결과를 이 맥의 루프백 주소로 보낸다. 받는 쪽은 scripts/mac.mjs 다. `--tell` 이 없으면 만들어지지 않는다.
import Foundation

final class HostLink {
    private let address: URL, session: URLSession

    init?(_ address: String?) {
        guard let address, let url = URL(string: address) else { return nil }
        self.address = url
        // 한 번에 하나씩 보내 온 차례를 지킨다.
        let setup = URLSessionConfiguration.ephemeral
        setup.httpMaximumConnectionsPerHost = 1
        session = URLSession(configuration: setup)
    }
    func send(_ kind: String, _ text: String) {
        var request = URLRequest(url: address.appendingPathComponent(kind))
        request.httpMethod = "POST"
        session.uploadTask(with: request, from: Data(text.utf8)).resume()
    }
}
